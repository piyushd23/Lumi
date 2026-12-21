// The world around Claude Code: meetings, the machine, music, a focus timer, water, the hour.
// Everything is read locally (osascript, pmset, ioreg, os.loadavg) and only turned into events for the page.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import type { BuddyEvent, Card } from './events.ts';

// The call link in a calendar event (its URL, location or notes): the meeting tile's click joins it.
const CALL = /https:\/\/(?:[\w-]+\.)?(?:zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|around\.co)\/[^\s"'<>]*/;
export const callLink = (...texts: (string | undefined)[]) => texts.map((t) => CALL.exec(t ?? '')?.[0]).find(Boolean);

const MAC = process.platform === 'darwin';
const WIN = process.platform === 'win32';
const MIN = 60_000;
export const AWAY_AFTER = 3 * MIN;     // no keyboard/mouse this long -> he sits down
export const WATER_EVERY = 45 * MIN;   // active (not away) time between water reminders
export const FOCUS = 25 * MIN, BREAK = 5 * MIN;
const MEETING_LEAD = 5 * MIN;          // remind this far ahead
const CAMERA_CHECK = 2.5 * MIN;        // show the camera this far ahead (checked once a minute)
const NIGHT_YAWN_EVERY = 20 * MIN;     // midnight to 5am

export interface Signals { away: boolean; lowBattery: boolean; hot: boolean; focus: boolean; music: string }

/** The tray's Show under the notch / Nudges and alerts ticks (POST /settings). All on by default. */
export interface AmbientPrefs {
  meetings: boolean; music: boolean; water: boolean; bed: boolean; health: boolean;
  todos: boolean; dev: boolean; clipboard: boolean; batterySaver: boolean;
}
export const LOW_DISK_GB = 10, LOW_MEMORY_PCT = 10;
/** What's in the player: shown in the tray (with its controls) while playing or paused. */
export interface Track { app: 'Spotify' | 'Music' | 'Browser'; name: string; artist: string; playing: boolean }

/** What he does when nothing else is going on. You being away wins; music is the least of it. */
export type Mood = 'idle' | 'away' | 'battery' | 'hot' | 'focus' | 'music';
/** What's going on around you, for Bob's brain (the most pressing first). */
export function mood(s: Signals): Mood {
  if (s.away) return 'away';
  if (s.lowBattery) return 'battery';
  if (s.hot) return 'hot';
  if (s.focus) return 'focus';
  if (s.music) return 'music';
  return 'idle';
}

const run = (cmd: string, args: string[]) => new Promise<string>((resolve) =>
  execFile(cmd, args, { timeout: 70_000 }, (err, out) => resolve(err ? '' : out.trim())));
const jxa = (script: string) => (MAC ? run('osascript', ['-l', 'JavaScript', '-e', script]) : Promise.resolve(''));

// Spotify, Apple Music, or active browser media tab (Chrome/Arc/Safari), only if already running.
const MUSIC = `ObjC.import('AppKit');
function run() {
  const apps = $.NSWorkspace.sharedWorkspace.runningApplications, ids = new Set(), out = [];
  for (let i = 0; i < apps.count; i++) ids.add(apps.objectAtIndex(i).bundleIdentifier.js);
  for (const [id, app] of [['com.spotify.client', 'Spotify'], ['com.apple.Music', 'Music']]) {
    if (!ids.has(id)) continue;
    try { const a = Application(id), st = a.playerState(); if (st === 'stopped') continue; const t = a.currentTrack();
      out.push({ app, name: t.name(), artist: t.artist(), playing: st === 'playing' }); } catch (e) {}
  }
  const active = out.find((t) => t.playing) || out[0];
  if (active) return JSON.stringify(active);
  for (const [id, name] of [['com.google.Chrome', 'Google Chrome'], ['company.thebrowser.Browser', 'Arc']]) {
    if (!ids.has(id)) continue;
    try {
      const b = Application(id);
      const t = b.windows[0].activeTab();
      const title = t.title();
      if (/YouTube|Spotify|SoundCloud|Music/i.test(title)) {
        return JSON.stringify({ app: 'Browser', name: title.replace(/ - YouTube$/, ''), artist: name, playing: true });
      }
    } catch (e) {}
  }
  return 'null';
}`;
export const trackLine = (t: Track | null) => (t ? `${t.name} — ${t.artist}` : '');
/** The song as a tile under the notch, while playing or paused; null when there's nothing in the player. */
export const musicCard = (t: Track | null): Card | null =>
  t ? { id: 'music', kind: 'music', title: t.name || t.app, note: t.artist, playing: t.playing, url: t.app } : null;
/** Play/pause, next or previous in that player. Never launches one. */
/** play and pause say which they mean (a spoken "pause" never starts the music); playpause toggles, like the tray button. */
export type MusicCmd = 'play' | 'pause' | 'playpause' | 'next' | 'previous';
const WIN_MEDIA = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(2000) | Out-Null; return $t.Result }
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$s = $mgr.GetCurrentSession()
if ($s) {
  $info = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $s.GetPlaybackInfo()
  @{ app = 'Browser'; name = $info.Title; artist = $info.Artist; playing = ($pb.PlaybackStatus -eq 'Playing') } | ConvertTo-Json -Compress
} else { 'null' }
`;

export function control(t: Track | null, cmd: MusicCmd) {
  if (!t) return Promise.resolve('');
  if (MAC && t.app !== 'Browser') {
    return run('osascript', ['-e', `tell application "${t.app}" to ${cmd === 'next' ? 'next track' : cmd === 'previous' ? 'previous track' : cmd}`]);
  }
  if (WIN) {
    const method = cmd === 'play' ? 'TryPlayAsync' : cmd === 'pause' ? 'TryPauseAsync' : cmd === 'playpause' ? 'TryTogglePlayPauseAsync' : cmd === 'next' ? 'TrySkipNextAsync' : 'TrySkipPreviousAsync';
    return run('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Runtime.WindowsRuntime; $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]; $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]; $t = $asTask.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null, @([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync())); $t.Wait(2000) | Out-Null; $s = $t.Result.GetCurrentSession(); if ($s) { $s.${method}() | Out-Null }`]);
  }
  return Promise.resolve('');
}

// Timed events starting in the next few minutes, via EventKit (so recurring ones like a standup show up).
// Asks for Calendar access the first time; denied = never anything.
const CALENDAR = `ObjC.import('EventKit');
function run() {
  const store = $.EKEventStore.alloc.init;
  if ($.EKEventStore.authorizationStatusForEntityType($.EKEntityTypeEvent) == 0) {
    let asked = true;
    store.requestFullAccessToEventsWithCompletion(() => { asked = false; });
    for (let i = 0; asked && i < 600; i++) $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1));
  }
  const pred = store.predicateForEventsWithStartDateEndDateCalendars($.NSDate.date, $.NSDate.dateWithTimeIntervalSinceNow(${MEETING_LEAD / 1000}), $());
  const evs = store.eventsMatchingPredicate(pred), out = [];
  for (let i = 0; i < evs.count; i++) {
    const e = evs.objectAtIndex(i);
    const txt = (v) => (v && !v.isNil() ? v.js : '');
    if (!e.allDay) out.push({ title: e.title.js, start: e.startDate.timeIntervalSince1970 * 1000,
      url: txt(e.URL && e.URL.absoluteString), location: txt(e.location), notes: txt(e.notes) });
  }
  return JSON.stringify(out);
}`;

async function battery() {
  if (MAC) {
    const m = (await run('pmset', ['-g', 'batt'])).match(/(\d+)%;\s*discharging/);
    return m ? Number(m[1]) : 100;
  }
  if (WIN) {
    const out = await run('powershell', ['-NoProfile', '-Command', '$b = Get-CimInstance Win32_Battery; if ($b -and $b.BatteryStatus -eq 1) { $b.EstimatedChargeRemaining } else { 100 }']);
    const n = Number(out.trim());
    return Number.isFinite(n) && n > 0 ? n : 100;
  }
  return 100;
}
async function idleMs() {
  if (MAC) {
    const m = (await run('ioreg', ['-c', 'IOHIDSystem', '-d', '4'])).match(/"HIDIdleTime" = (\d+)/);
    return m ? Number(m[1]) / 1e6 : 0;   // ns -> ms
  }
  if (WIN) {
    const out = await run('powershell', ['-NoProfile', '-Command', 'Add-Type @" \nusing System; using System.Runtime.InteropServices; public struct LII { public uint cbSize; public uint dwTime; } public class Idle { [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LII l); public static uint Ms() { var l = new LII(); l.cbSize = (uint)Marshal.SizeOf(l); GetLastInputInfo(ref l); return (uint)Environment.TickCount - l.dwTime; } }\n"@; [Idle]::Ms()']);
    const n = Number(out.trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}
// ponytail: load average per core stands in for "hot"; real thermal state needs a native helper.
const hot = () => os.loadavg()[0] / os.cpus().length > 0.9;
/** "System-wide memory free percentage: 23%" -> 23 (100 when unknown). */
export const memoryFree = (out: string) => Number(/free percentage:\s*(\d+)%/.exec(out)?.[1] ?? 100);
/** `df -k /` -> free GB on the startup disk (Infinity when unknown). */
export const diskFreeGb = (out: string) => { const n = Number(out.trim().split('\n').at(-1)?.split(/\s+/)[3]); return n ? n / 1024 / 1024 : Infinity; };

const short = (s: string, n = 26) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

export function startAmbient(send: (ev: BuddyEvent) => void, onTick?: (away: boolean, batterySaver: boolean) => void) {
  const s: Signals = { away: false, lowBattery: false, hot: false, focus: false, music: '' };
  const prefs: AmbientPrefs = { meetings: true, music: true, water: true, bed: true, health: true, todos: true, dev: true, clipboard: true, batterySaver: false };
  let track: Track | null = null, lowMemory = false, diskDay = '', shownTrack = '', lowBtDevice = '';
  let sysCycle = 0;
  /** Keeps the music tile in step with the player: sent only when the song or play/pause changes. */
  const showTrack = () => {
    const card = prefs.music ? musicCard(track) : null, key = JSON.stringify(card);
    if (key === shownTrack) return;
    shownTrack = key;
    send(card ? { card } : { uncard: 'music' });
  };
  let lastWater = Date.now(), lastYawn = 0, focusTimer: NodeJS.Timeout | undefined;
  const reminded = new Set<string>(), checked = new Set<string>();
  const session = 'ambient';
  // While focusing, only meetings get through: everything else is held and counted on the focus tile.
  let held: string[] = [], focusEnds = 0;
  const focusCard = () => send({ card: { id: 'focus', kind: 'focus', title: s.focus ? 'Focus' : 'Held back', at: s.focus ? focusEnds : undefined, held } });
  const say = (bubble: string, urgent = false, icon?: BuddyEvent['icon']) => {
    if (s.focus && !urgent) { held.push(bubble); focusCard(); return; }
    send({ bubble, session, icon });
  };

  async function system() {
    sysCycle++;
    // In battery saver mode, run heavy system checks half as often.
    if (prefs.batterySaver && sysCycle % 2 === 1) return;
    const [pct, idle] = (MAC || WIN) ? await Promise.all([battery(), idleMs()]) : [100, 0];
    const away = idle >= AWAY_AFTER;
    if (pct <= 10 && !s.lowBattery && prefs.health) say(`battery ${pct}%`, true);
    Object.assign(s, { away, lowBattery: prefs.health && pct <= 10, hot: prefs.health && hot() });
    if (prefs.health && !away) {
      let free = 100, gb = Infinity;
      if (MAC) {
        const [mem, disk] = await Promise.all([run('memory_pressure', []), run('df', ['-k', '/'])]);
        free = memoryFree(mem);
        gb = diskFreeGb(disk);
      } else if (WIN) {
        free = Math.round((os.freemem() / os.totalmem()) * 100);
        try { const st = fs.statfsSync('C:\\'); gb = (st.bfree * st.bsize) / 1024 / 1024 / 1024; } catch {}
      }
      const day = new Date().toDateString();
      if (free < LOW_MEMORY_PCT && !lowMemory) say("memory's tight", true);
      lowMemory = free < LOW_MEMORY_PCT;
      if (gb < LOW_DISK_GB && diskDay !== day) { diskDay = day; say(`disk almost full · ${Math.floor(gb)} GB left`, true); }
      // Check Bluetooth/AirPods battery every 4th cycle (~1-2 min) on macOS
      if (MAC && sysCycle % 4 === 0) {
        const bt = await run('ioreg', ['-r', '-c', 'AppleDeviceManagementHIDEventService', '-l']);
        const m = /"BatteryPercent"\s*=\s*(\d+)/.exec(bt);
        const btPct = m ? Number(m[1]) : 100;
        if (btPct <= 15 && lowBtDevice !== 'low') { lowBtDevice = 'low'; say(`accessory battery ${btPct}%`); }
        else if (btPct > 20) lowBtDevice = '';
      }
    }
    if (!away) {
      try {
        if (MAC) track = JSON.parse((await jxa(MUSIC)) || 'null');
        else if (WIN) track = JSON.parse((await run('powershell', ['-NoProfile', '-Command', WIN_MEDIA])) || 'null');
      } catch { track = null; }
      const music = track?.playing && prefs.music ? trackLine(track) : '';
      if (music && music !== s.music) say(`♪ ${short(music)}`);
      s.music = music;
      showTrack();
    }
    onTick?.(away, prefs.batterySaver);
  }

  async function clockwork() {
    const now = Date.now(), h = new Date(now).getHours();
    if (s.away) lastWater = now; // away time doesn't count
    else if (now - lastWater >= WATER_EVERY) { lastWater = now; if (prefs.water) say('water break', false, 'glass'); }
    if (!s.away && h < 5 && now - lastYawn >= NIGHT_YAWN_EVERY) { lastYawn = now; if (prefs.bed) say(`it's ${hourLabel(h)}… bed?`, false, 'moon'); }
    if (prefs.meetings) try {
      type Ev = { title: string; start: number; url?: string; location?: string; notes?: string };
      for (const e of JSON.parse((await jxa(CALENDAR)) || '[]') as Ev[]) {
        const key = `${e.title}@${e.start}`;
        // About 2 minutes out: a look at yourself before the call (the page shows the camera for a few seconds).
        if (!checked.has(key) && e.start - Date.now() <= CAMERA_CHECK) { checked.add(key); send({ mirror: true, bubble: 'camera check', session }); }
        if (reminded.has(key)) continue;
        reminded.add(key);
        send({ card: { id: `meeting:${key}`, kind: 'meeting', title: e.title || 'Meeting', at: e.start, url: callLink(e.url, e.location, e.notes) } });
        say(`${short(e.title || 'meeting', 20)} in ${Math.max(1, Math.round((e.start - Date.now()) / MIN))}`, true, 'clock');
      }
    } catch { /* no calendar access */ }
    if (reminded.size > 200) { reminded.clear(); checked.clear(); }
  }

  /** Pomodoro: FOCUS minutes working with you, a stretch, BREAK minutes off, repeat until stopped. */
  function focus(on: boolean) {
    clearTimeout(focusTimer);
    const work = () => {
      say(`focus · ${FOCUS / MIN} min`);
      s.focus = true; held = []; focusEnds = Date.now() + FOCUS; focusCard();
      focusTimer = setTimeout(rest, FOCUS);
    };
    // Focus over: what it held stays as a "Held back" tile until you look; nothing held, no tile.
    const settle = () => (held.length ? focusCard() : send({ uncard: 'focus' }));
    const rest = () => {
      s.focus = false; settle(); say(`break · ${BREAK / MIN} min`, false, 'figure');
      focusTimer = setTimeout(work, BREAK);
    };
    if (on) work();
    else if (s.focus) { s.focus = false; settle(); say('focus off'); }
  }

  const tick = (f: () => Promise<void>, ms: number) => { f(); setInterval(f, ms).unref(); };
  tick(system, 15_000);
  tick(clockwork, MIN);
  /** Tray settings: a tick turned off stops it now (the music mood, the battery worry) and from then on. */
  function configure(next: Partial<AmbientPrefs>) {
    for (const k of Object.keys(prefs) as (keyof AmbientPrefs)[]) if (typeof next[k] === 'boolean') prefs[k] = next[k];
    if (!prefs.music) s.music = '';
    showTrack();
    if (!prefs.health) Object.assign(s, { lowBattery: false, hot: false });
  }
  /** The tray's live rows: the song and the focus timer. */
  const now = () => ({ track: prefs.music ? track : null, focus: s.focus, focusEnds: s.focus ? focusEnds : 0 });
  async function music(cmd: MusicCmd) {
    await control(track, cmd);
    await new Promise((r) => setTimeout(r, 400));   // let the player settle, then read it back
    try {
      if (MAC) track = JSON.parse((await jxa(MUSIC)) || 'null');
      else if (WIN) track = JSON.parse((await run('powershell', ['-NoProfile', '-Command', WIN_MEDIA])) || 'null');
    } catch { /* keep the old one */ }
    showTrack();
    return track;
  }

  /** The music tile as it is now, for a page that just connected. */
  const song = () => (prefs.music ? musicCard(track) : null);
  return { focus, mood: () => mood(s), configure, now, music, song };
}
