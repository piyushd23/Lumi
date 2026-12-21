// Quick Mac commands that need no model: "lock the screen", "dark mode", "what's on port 3000", "kill port 3000",
// "pause the music". Anything that can't be undone (emptying the trash, killing a process) asks first.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { promisify } from 'node:util';
import { act } from './hands.ts';
import type { MusicCmd } from './ambient.ts';
import { snapFrontWindow, type SnapPosition } from './window.ts';

const run = promisify(execFile);
const osa = (script: string) => run('osascript', ['-e', script]);
const ps = (script: string) => run('powershell', ['-NoProfile', '-Command', script]);
const WIN = process.platform === 'win32';

export type MacCommand =
  | { cmd: 'lock' | 'screen_text' | 'screen_qr' | 'sleep_display' | 'empty_trash' | 'eject' | 'dark' | 'light' | 'toggle_dark' | 'hide_icons' | 'show_icons' | 'todo_list' | 'clip_show' | 'clip_clear' | 'dev_list' | 'timer_list' }
  | { cmd: 'music'; arg: MusicCmd }
  | { cmd: 'port' | 'kill_port'; port: number }
  | { cmd: 'todo_add' | 'todo_done' | 'todo_pin' | 'timer_cancel'; text: string }
  | { cmd: 'timer_start'; label: string; ms: number }
  | { cmd: 'snap'; pos: SnapPosition };

const RULES: [RegExp, (m: RegExpExecArray) => MacCommand][] = [
  [/^lock (?:the |my )?(?:screen|mac|computer)$/, () => ({ cmd: 'lock' })],
  [/^(?:copy|grab) (?:the |all the |all )?text (?:on|from) (?:the |my )?screen$/, () => ({ cmd: 'screen_text' })],
  [/^(?:read|scan) (?:the |this )?(?:qr(?: code)?|barcode)(?: on (?:the |my )?screen)?$/, () => ({ cmd: 'screen_qr' })],
  [/^(?:sleep|turn off) (?:the |my )?(?:display|screen)$/, () => ({ cmd: 'sleep_display' })],
  [/^empty (?:the |my )?(?:trash|bin)$/, () => ({ cmd: 'empty_trash' })],
  [/^eject (?:all|everything|all (?:the )?(?:disks|drives))$/, () => ({ cmd: 'eject' })],
  [/^(?:turn on |switch to |use )?dark mode(?: on)?$/, () => ({ cmd: 'dark' })],
  [/^(?:turn on |switch to |use )?light mode(?: on)?$|^turn off dark mode$/, () => ({ cmd: 'light' })],
  [/^toggle dark mode$/, () => ({ cmd: 'toggle_dark' })],
  [/^(?:hide|clean up) (?:the |my )?desktop(?: icons)?$/, () => ({ cmd: 'hide_icons' })],
  [/^show (?:the |my )?desktop icons$/, () => ({ cmd: 'show_icons' })],
  // "stop" alone is left to Bob (it may mean him); "stop the music" pauses.
  [/^(?:pause(?: the)?(?: music| song| spotify)?|stop(?: the)? (?:music|song|spotify))$/, () => ({ cmd: 'music', arg: 'pause' })],
  [/^(?:play|resume)(?: the)?(?: music| song| spotify)?$/, () => ({ cmd: 'music', arg: 'play' })],
  [/^(?:next|skip)(?: (?:song|track))?$|^skip (?:this )?(?:song|track)$/, () => ({ cmd: 'music', arg: 'next' })],
  [/^previous(?: (?:song|track))?$|^(?:go )?back a (?:song|track)$/, () => ({ cmd: 'music', arg: 'previous' })],
  [/^(?:what'?s|what is|who'?s) (?:running )?on port (\d{1,5})$/, (m) => ({ cmd: 'port', port: Number(m[1]) })],
  [/^(?:kill|stop|free) (?:whatever'?s on |the process on )?port (\d{1,5})$/, (m) => ({ cmd: 'kill_port', port: Number(m[1]) })],
  // To-Dos (zero-LLM)
  [/^(?:add|remind me to|todo:?)\s+(.+?)(?:\s+to (?:my )?(?:todo|todos|tasks|list))?$/, (m) => ({ cmd: 'todo_add', text: m[1] })],
  [/^(?:list|show|what are)(?: my)? (?:todos|to-dos|tasks|todo list)$/, () => ({ cmd: 'todo_list' })],
  [/^(?:done|complete|finish|check off)\s+(.+)$/, (m) => ({ cmd: 'todo_done', text: m[1] })],
  [/^pin\s+(?:task\s+)?(.+)$/, (m) => ({ cmd: 'todo_pin', text: m[1] })],
  // Named Timers (zero-LLM): "set a 10 min tea timer", "timer 5m", "cancel tea timer"
  [/^(?:set (?:a )?)?(\d+)\s*(?:min|mins|minute|minutes|m)\s+(.+?)\s*timer$/, (m) => ({ cmd: 'timer_start', label: m[2], ms: Number(m[1]) * 60_000 })],
  [/^(?:set (?:a )?)?timer (?:for )?(\d+)\s*(min|mins|minute|minutes|m|sec|secs|second|seconds|s)(?:\s+(?:for|named)\s+(.+))?$/, (m) => ({ cmd: 'timer_start', label: m[3] || 'Timer', ms: Number(m[1]) * (m[2].startsWith('s') ? 1000 : 60_000) })],
  [/^(?:cancel|stop)\s+(.+?)\s*timer$/, (m) => ({ cmd: 'timer_cancel', text: m[1] })],
  [/^(?:list|show)\s+timers$/, () => ({ cmd: 'timer_list' })],
  // Clipboard & Dev Servers
  [/^(?:show|what'?s in)(?: my)? clipboard$/, () => ({ cmd: 'clip_show' })],
  [/^clear(?: my)? clipboard$/, () => ({ cmd: 'clip_clear' })],
  [/^(?:what|which|list|show)(?: dev)? servers(?: are running)?$/, () => ({ cmd: 'dev_list' })],
  // Window Snapping (zero-LLM)
  [/^(?:snap(?: window)? )?(left|right|top|bottom)(?: half)?$/, (m) => ({ cmd: 'snap', pos: m[1] as SnapPosition })],
  [/^(?:maximize|full ?screen)(?: the)?(?: window)?$|^snap max$/, () => ({ cmd: 'snap', pos: 'max' })],
  [/^center(?: the)?(?: window)?$|^snap center$/, () => ({ cmd: 'snap', pos: 'center' })],
];

export function macCommand(text: string): MacCommand | undefined {
  const t = text.trim().toLowerCase().replace(/^(?:hey (?:bob|notchpulse|milo|lumi),?\s*|please\s+|can you\s+|(?:bob|notchpulse|milo|lumi),?\s*)+/, '').replace(/[.!?]+$/, '').replace(/\s+please$/, '');
  for (const [re, make] of RULES) { const m = re.exec(t); if (m) { const c = make(m); return 'port' in c && (c.port < 1 || c.port > 65535) ? undefined : c; } }
}

/** `lsof -F pcuL` output -> the listening processes: [{pid, name, user}]. */
export function listeners(out: string) {
  const list: { pid: number; name: string; user: string }[] = [];
  for (const line of out.split('\n')) {
    if (line[0] === 'p') list.push({ pid: Number(line.slice(1)), name: '', user: '' });
    else if (line[0] === 'c' && list.length) list.at(-1)!.name = line.slice(1);
    else if (line[0] === 'L' && list.length) list.at(-1)!.user = line.slice(1);
  }
  return list;
}
const onPort = async (port: number) => {
  if (WIN) {
    const { stdout } = await run('netstat', ['-ano', '-p', 'TCP']).catch(() => ({ stdout: '' }));
    const me = os.userInfo().username;
    const pids = new Set<number>();
    for (const line of stdout.split(/\r?\n/)) {
      const parts = line.trim().split(/\s+/);
      if (parts[0] === 'TCP' && parts[3] === 'LISTENING' && parts[1]?.endsWith(`:${port}`)) {
        const pid = Number(parts[4]);
        if (pid) pids.add(pid);
      }
    }
    return [...pids].map((pid) => ({ pid, name: 'process', user: me }));
  }
  return listeners((await run('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-FpcL']).catch(() => ({ stdout: '' }))).stdout);
};

/** The screen, read on this Mac by Apple's Vision (his hands helper): its text and any QR codes. */
async function readScreen() {
  const file = path.join(os.tmpdir(), `bob-read-${process.pid}.png`);
  try {
    await run('screencapture', ['-x', '-t', 'png', '-m', file]);
    return await act<{ text: string; codes: string[] }>('read', { file });
  } finally { fs.rmSync(file, { force: true }); }
}
const copy = (text: string) => new Promise<void>((resolve) => {
  const p = spawn(WIN ? 'clip' : 'pbcopy');
  p.on('close', () => resolve());
  p.stdin.end(text);
});

export interface MacDeps {
  ask(question: string): Promise<boolean>;
  music(arg: MusicCmd): Promise<{ name: string; playing: boolean } | null>;
  todos?: {
    add(text: string): { text: string };
    list(): { text: string; pinned?: boolean }[];
    toggle(q: string, forceDone?: boolean): { text: string } | undefined;
    pin(q: string): { text: string } | undefined;
  };
  timers?: {
    start(label: string, ms: number): { label: string; endsAt: number };
    cancel(q: string): boolean;
    list(): { label: string; endsAt: number }[];
  };
  clipboard?: { list(): { text: string }[]; clear(): void };
  dev?: { list(): { port: number; name: string }[] };
}

/** Runs it and says what happened, in a line. */
export async function runMac(c: MacCommand, deps: MacDeps): Promise<string> {
  switch (c.cmd) {
    case 'lock':
      if (WIN) { await run('rundll32.exe', ['user32.dll,LockWorkStation']); return 'Locked.'; }
      await act('key', { text: 'ctrl+cmd+q' });   // his hands helper holds Accessibility; osascript would need its own
      return 'Locked.';
    case 'screen_text': {
      if (WIN) return 'Screen OCR is currently macOS-only.';
      const { text } = await readScreen();
      if (!text.trim()) return "I couldn't find any text on your screen.";
      await copy(text);
      return `Copied ${text.split('\n').length} lines from your screen.`;
    }
    case 'screen_qr': {
      if (WIN) return 'QR scanning is currently macOS-only.';
      const { codes } = await readScreen();
      if (!codes.length) return "I don't see a QR code on your screen.";
      await copy(codes[0]);
      return `Copied: ${codes[0].slice(0, 200)}${codes.length > 1 ? ` (and ${codes.length - 1} more)` : ''}`;
    }
    case 'sleep_display':
      if (WIN) { await ps('(Add-Type "[DllImport(\\"user32.dll\\")]public static extern int SendMessage(int hWnd,int hMsg,int wParam,int lParam);" -Name a -PassThru)::SendMessage(-1,0x0112,0xF170,2)'); return 'Display off.'; }
      await run('pmset', ['displaysleepnow']); return 'Display off.';
    case 'empty_trash':
      if (!(await deps.ask('Empty the trash? This can’t be undone.'))) return 'Left the trash alone.';
      if (WIN) { await ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue'); return 'Recycle Bin emptied.'; }
      await osa('tell application "Finder" to empty trash');
      return 'Trash emptied.';
    case 'eject': {
      if (WIN) return 'Eject all is macOS-only.';
      const { stdout } = await osa('tell application "Finder" to set d to every disk whose ejectable is true\nset n to count of d\ntell application "Finder" to eject d\nreturn n');
      return Number(stdout) ? `Ejected ${Number(stdout)} disk${Number(stdout) > 1 ? 's' : ''}.` : 'Nothing to eject.';
    }
    case 'dark': case 'light': case 'toggle_dark': {
      if (WIN) {
        const val = c.cmd === 'toggle_dark'
          ? '$v = 1 - (Get-ItemPropertyValue -Path HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize -Name AppsUseLightTheme);'
          : `$v = ${c.cmd === 'dark' ? 0 : 1};`;
        await ps(`${val} Set-ItemProperty -Path HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize -Name AppsUseLightTheme -Value $v; Set-ItemProperty -Path HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize -Name SystemUsesLightTheme -Value $v`);
        return c.cmd === 'light' ? 'Light mode.' : c.cmd === 'dark' ? 'Dark mode.' : 'Switched.';
      }
      const to = c.cmd === 'toggle_dark' ? 'not dark mode' : String(c.cmd === 'dark');
      await osa(`tell application "System Events" to tell appearance preferences to set dark mode to ${to}`);
      return c.cmd === 'light' ? 'Light mode.' : c.cmd === 'dark' ? 'Dark mode.' : 'Switched.';
    }
    case 'hide_icons': case 'show_icons':
      if (WIN) return 'Hiding desktop icons is macOS-only.';
      await run('defaults', ['write', 'com.apple.finder', 'CreateDesktop', '-bool', String(c.cmd === 'show_icons')]);
      await run('killall', ['Finder']).catch(() => {});
      return c.cmd === 'hide_icons' ? 'Desktop icons hidden. Say "show desktop icons" to bring them back.' : 'Desktop icons are back.';
    case 'music': {
      const t = await deps.music(c.arg);
      return t ? (c.arg === 'play' || c.arg === 'pause' || c.arg === 'playpause' ? `${t.playing ? 'Playing' : 'Paused'} ${t.name}.` : `Now: ${t.name}.`) : 'Nothing is playing in Spotify or Music.';
    }
    case 'port': {
      const l = await onPort(c.port);
      return l.length ? l.map((p) => `${p.name} (pid ${p.pid}) is on port ${c.port}`).join('; ') + '.' : `Nothing is listening on port ${c.port}.`;
    }
    case 'kill_port': {
      const me = os.userInfo().username, l = await onPort(c.port);
      if (!l.length) return `Nothing is listening on port ${c.port}.`;
      const mine = l.filter((p) => p.user === me && p.pid !== process.pid);   // never another user's process, never Bob
      if (!mine.length) return `${l[0].name} on port ${c.port} isn't yours to stop.`;
      if (!(await deps.ask(`Stop ${mine.map((p) => p.name).join(', ')} on port ${c.port}?`))) return 'Left it running.';
      for (const p of mine) { try { process.kill(p.pid); } catch { /* already gone */ } }
      return `Stopped ${mine.map((p) => p.name).join(', ')}. Port ${c.port} is free.`;
    }
    case 'todo_add': {
      if (!deps.todos) return 'To-do store is not available.';
      const item = deps.todos.add(c.text);
      return `Added to-do: "${item.text}".`;
    }
    case 'todo_list': {
      const items = deps.todos?.list() ?? [];
      return items.length ? `Tasks (${items.length}): ${items.slice(0, 4).map((t) => (t.pinned ? '★ ' : '') + t.text).join(' · ')}` : 'Your to-do list is empty.';
    }
    case 'todo_done': {
      const item = deps.todos?.toggle(c.text, true);
      return item ? `Completed: "${item.text}".` : `Couldn't find an open task matching "${c.text}".`;
    }
    case 'todo_pin': {
      const item = deps.todos?.pin(c.text);
      return item ? `Pinned: "${item.text}".` : `Couldn't find an open task matching "${c.text}".`;
    }
    case 'timer_start': {
      if (!deps.timers || c.ms < 1000) return 'Give me a valid timer duration.';
      const t = deps.timers.start(c.label, c.ms);
      const mins = Math.round(c.ms / 60_000);
      return `Started ${t.label} for ${mins >= 1 ? `${mins} min` : `${Math.round(c.ms / 1000)}s`}.`;
    }
    case 'timer_cancel':
      return deps.timers?.cancel(c.text) ? `Cancelled ${c.text} timer.` : `No active timer matching "${c.text}".`;
    case 'timer_list': {
      const list = deps.timers?.list() ?? [];
      return list.length ? list.map((t) => `${t.label} (${Math.max(1, Math.round((t.endsAt - Date.now()) / 60_000))}m)`).join(', ') : 'No active timers.';
    }
    case 'clip_show': {
      const items = deps.clipboard?.list() ?? [];
      return items.length ? `Recent (${items.length}): ${items.slice(0, 3).map((x) => x.text.replace(/\s+/g, ' ').slice(0, 30)).join(' | ')}` : 'Clipboard history is empty.';
    }
    case 'clip_clear':
      deps.clipboard?.clear();
      return 'Clipboard history cleared.';
    case 'dev_list': {
      const list = deps.dev?.list() ?? [];
      return list.length ? `Running: ${list.map((p) => `localhost:${p.port} (${p.name})`).join(', ')}.` : 'No local dev servers detected.';
    }
    case 'snap':
      return snapFrontWindow(c.pos);
  }
}
