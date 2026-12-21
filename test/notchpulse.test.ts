import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TodoStore } from '../server/todos.ts';
import { TimerManager } from '../server/timers.ts';
import { parseListeningPorts, parseWinListeningPorts } from '../server/devmon.ts';
import { ClipboardMonitor } from '../server/clipboard.ts';
import { macCommand, runMac } from '../server/mac.ts';
import { snapBounds } from '../server/window.ts';

describe('TodoStore', () => {
  const tmpFile = path.join(os.tmpdir(), `notchpulse-todos-${process.pid}.json`);
  afterEach(() => { fs.rmSync(tmpFile, { force: true }); });

  it('adds, pins, toggles, and builds a notch card', () => {
    const events: unknown[] = [];
    const store = new TodoStore((ev) => events.push(ev), tmpFile);
    const t1 = store.add('Ship auth fix');
    const t2 = store.add('Write release notes', true);

    expect(store.list()).toHaveLength(2);
    expect(store.pinned()?.id).toBe(t2.id);
    expect(store.card()?.title).toBe('Write release notes');
    expect(store.card()?.note).toBe('+1 more task');

    store.toggle('release', true);
    expect(store.list()).toHaveLength(1);
    expect(store.pinned()?.id).toBe(t1.id);
    expect(store.clearDone()).toBe(1);
    expect(events.length).toBeGreaterThan(0);
  });
});

describe('TimerManager', () => {
  it('starts, lists, and cancels named timers', () => {
    const events: unknown[] = [];
    const mgr = new TimerManager((ev) => events.push(ev));
    mgr.start('Tea', 60_000);
    expect(mgr.list()).toHaveLength(1);
    expect(mgr.cards()[0].title).toBe('Tea');
    expect(mgr.cancel('tea')).toBe(true);
    expect(mgr.list()).toHaveLength(0);
    mgr.cancelAll();
  });
});

describe('DevMonitor parser', () => {
  it('extracts unique listening dev server ports on macOS', () => {
    const sample = [
      'p1234', 'cnode', 'n*:3000',
      'p5678', 'cvite', 'n127.0.0.1:5173',
      'p9999', 'cControlCenter', 'n*:5000',
    ].join('\n');
    const ports = parseListeningPorts(sample, 1);
    expect(ports.map((p) => p.port)).toEqual([3000, 5000, 5173]);
  });

  it('extracts unique listening dev server ports on Windows', () => {
    const netstat = [
      '  TCP    0.0.0.0:3000           0.0.0.0:0              LISTENING       1234',
      '  TCP    127.0.0.1:5173         0.0.0.0:0              LISTENING       5678',
    ].join('\n');
    const tasklist = [
      '"node.exe","1234","Console","1","50,000 K"',
      '"vite.exe","5678","Console","1","40,000 K"',
    ].join('\n');
    const ports = parseWinListeningPorts(netstat, tasklist, 1);
    expect(ports).toEqual([
      { port: 3000, name: 'node', pid: 1234 },
      { port: 5173, name: 'vite', pid: 5678 },
    ]);
  });
});

describe('ClipboardMonitor', () => {
  it('deduplicates items and builds a card', () => {
    const clip = new ClipboardMonitor();
    clip.push('hello world');
    clip.push('second item');
    clip.push('hello world');
    expect(clip.list().map((x) => x.text)).toEqual(['hello world', 'second item']);
    expect(clip.card()?.title).toBe('Clipboard (2)');
    clip.clear();
    expect(clip.card()).toBeNull();
  });
});

describe('Zero-LLM Mac commands for new features', () => {
  it('parses and runs todo, timer, clipboard, and dev server commands', async () => {
    const tmpFile = path.join(os.tmpdir(), `notchpulse-mac-todos-${process.pid}.json`);
    const todos = new TodoStore(undefined, tmpFile);
    const timers = new TimerManager(() => {});
    const clipboard = new ClipboardMonitor();
    clipboard.push('copied snippet');
    const deps = {
      ask: vi.fn(async () => true),
      music: vi.fn(async () => null),
      todos,
      timers,
      clipboard,
      dev: { list: () => [{ port: 3000, name: 'node' }] },
    };

    expect(await runMac(macCommand('add test NotchPulse to my todo')!, deps)).toContain('Added to-do');
    expect(await runMac(macCommand('list my todos')!, deps)).toContain('test notchpulse');
    expect(await runMac(macCommand('done test NotchPulse')!, deps)).toContain('Completed');
    expect(await runMac(macCommand('set a 5 min coffee timer')!, deps)).toContain('Started coffee');
    expect(await runMac(macCommand('cancel coffee timer')!, deps)).toContain('Cancelled');
    expect(await runMac(macCommand('show my clipboard')!, deps)).toContain('copied snippet');
    expect(await runMac(macCommand('what dev servers are running')!, deps)).toContain('localhost:3000');

    fs.rmSync(tmpFile, { force: true });
    timers.cancelAll();
  });

  it('computes window snap bounds and parses snap commands', () => {
    const screen = { x: 0, y: 25, w: 1440, h: 875 };
    expect(snapBounds('left', screen)).toEqual({ x: 0, y: 25, w: 720, h: 875 });
    expect(snapBounds('right', screen)).toEqual({ x: 720, y: 25, w: 720, h: 875 });
    expect(snapBounds('max', screen)).toEqual(screen);
    expect(macCommand('snap left')).toEqual({ cmd: 'snap', pos: 'left' });
    expect(macCommand('maximize window')).toEqual({ cmd: 'snap', pos: 'max' });
    expect(macCommand('center window')).toEqual({ cmd: 'snap', pos: 'center' });
  });
});
