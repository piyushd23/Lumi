// Lightweight local dev server & port monitor.
// Polls listening TCP ports on localhost when active, skipping when user is away.
import { execFile } from 'node:child_process';
import type { BuddyEvent, Card } from './events.ts';

const MAC = process.platform === 'darwin';
const WIN = process.platform === 'win32';
const DEV_PORTS = new Set([3000, 3001, 4000, 4200, 4321, 5000, 5173, 5174, 8000, 8080, 8081, 8888, 9000]);
const DEV_PROCS = /^(node|vite|next|python|python3|uvicorn|gunicorn|ruby|rails|go|cargo|bun|deno|php|docker|caddy|nginx)/i;

export interface DevPort {
  port: number;
  name: string;
  pid: number;
}

export function parseListeningPorts(lsofOut: string, ignorePid = process.pid): DevPort[] {
  const results: DevPort[] = [];
  const seen = new Set<number>();
  let pid = 0;
  let name = '';
  for (const line of lsofOut.split('\n')) {
    if (line.startsWith('p')) {
      pid = Number(line.slice(1));
      name = '';
    } else if (line.startsWith('c')) {
      name = line.slice(1);
    } else if (line.startsWith('n') && pid && pid !== ignorePid) {
      const m = /:(\d+)$/.exec(line.slice(1));
      if (!m) continue;
      const port = Number(m[1]);
      if (seen.has(port)) continue;
      if (DEV_PORTS.has(port) || (port >= 3000 && port <= 9999 && DEV_PROCS.test(name))) {
        seen.add(port);
        results.push({ port, name: name || 'server', pid });
      }
    }
  }
  return results.sort((a, b) => a.port - b.port);
}

export function parseWinListeningPorts(netstatOut: string, tasklistOut = '', ignorePid = process.pid): DevPort[] {
  const names = new Map<number, string>();
  for (const line of tasklistOut.split(/\r?\n/)) {
    const m = /^"([^"]+)","(\d+)"/.exec(line.trim());
    if (m) names.set(Number(m[2]), m[1].replace(/\.exe$/i, ''));
  }
  const results: DevPort[] = [];
  const seen = new Set<number>();
  for (const line of netstatOut.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] !== 'TCP' || parts[3] !== 'LISTENING') continue;
    const m = /:(\d+)$/.exec(parts[1] ?? '');
    const pid = Number(parts[4]);
    if (!m || !pid || pid === ignorePid) continue;
    const port = Number(m[1]);
    if (seen.has(port)) continue;
    const name = names.get(pid) ?? 'server';
    if (DEV_PORTS.has(port) || (port >= 3000 && port <= 9999 && DEV_PROCS.test(name))) {
      seen.add(port);
      results.push({ port, name, pid });
    }
  }
  return results.sort((a, b) => a.port - b.port);
}

const runLsof = () => new Promise<string>((resolve) => {
  if (!MAC) return resolve('');
  execFile('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn'], { timeout: 3000 }, (err, out) => resolve(err ? '' : out));
});

const runWinNetstat = () => Promise.all([
  new Promise<string>((r) => execFile('netstat', ['-ano', '-p', 'TCP'], { timeout: 3000 }, (e, out) => r(e ? '' : out))),
  new Promise<string>((r) => execFile('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 3000 }, (e, out) => r(e ? '' : out))),
]);

export class DevMonitor {
  private ports: DevPort[] = [];
  private lastKey = '';
  private enabled = true;
  private onChange?: (ev: BuddyEvent) => void;

  constructor(onChange?: (ev: BuddyEvent) => void) {
    this.onChange = onChange;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.lastKey = '';
      this.onChange?.({ uncard: 'dev' });
    } else {
      this.emit();
    }
  }

  async poll(away = false) {
    if ((!MAC && !WIN) || !this.enabled || away) return;
    if (MAC) {
      this.ports = parseListeningPorts(await runLsof());
    } else if (WIN) {
      const [ns, tl] = await runWinNetstat();
      this.ports = parseWinListeningPorts(ns, tl);
    }
    this.emit();
  }

  list(): DevPort[] {
    return [...this.ports];
  }

  card(): Card | null {
    if (!this.enabled || !this.ports.length) return null;
    const first = this.ports[0];
    const summary = this.ports.slice(0, 4).map((p) => `:${p.port} (${p.name})`).join(', ');
    return {
      id: 'dev',
      kind: 'dev',
      title: this.ports.length === 1 ? `localhost:${first.port}` : `${this.ports.length} dev servers`,
      note: this.ports.length === 1 ? first.name : this.ports.slice(0, 3).map((p) => `:${p.port}`).join(' · '),
      url: `http://localhost:${first.port}`,
      held: [summary],
    };
  }

  emit() {
    if (!this.onChange) return;
    const c = this.card();
    const key = JSON.stringify(c);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.onChange(c ? { card: c } : { uncard: 'dev' });
  }
}
