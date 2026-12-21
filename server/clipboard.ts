// Lightweight in-memory clipboard history watcher (macOS pbpaste).
// Never writes clipboard contents to disk for privacy.
import { execFile } from 'node:child_process';
import type { BuddyEvent, Card } from './events.ts';

const MAC = process.platform === 'darwin';
const WIN = process.platform === 'win32';
const MAX_ITEMS = 10;

export interface ClipItem {
  id: string;
  text: string;
  at: number;
}

const pbpaste = () => new Promise<string>((resolve) => {
  if (MAC) return execFile('pbpaste', [], { timeout: 2000, maxBuffer: 64 * 1024 }, (err, out) => resolve(err ? '' : out));
  if (WIN) return execFile('powershell', ['-NoProfile', '-Command', 'Get-Clipboard'], { timeout: 2500, maxBuffer: 64 * 1024 }, (err, out) => resolve(err ? '' : out));
  resolve('');
});

export class ClipboardMonitor {
  private items: ClipItem[] = [];
  private last = '';
  private enabled = true;
  private onChange?: (ev: BuddyEvent) => void;

  constructor(onChange?: (ev: BuddyEvent) => void) {
    this.onChange = onChange;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.onChange?.({ uncard: 'clipboard' });
    else this.emit();
  }

  async poll(away = false) {
    if ((!MAC && !WIN) || !this.enabled || away) return;
    const text = (await pbpaste()).trim();
    if (!text || text === this.last || text.length > 4000) return;
    // Skip probable secrets/tokens from appearing in the notch card
    if (/^(?:sk-|ghp_|gho_|AIza|xoxb-|Bearer\s)/i.test(text)) return;
    this.last = text;
    this.push(text);
  }

  push(text: string) {
    const clean = text.trim();
    if (!clean) return;
    this.items = this.items.filter((x) => x.text !== clean);
    this.items.unshift({ id: Date.now().toString(36), text: clean, at: Date.now() });
    if (this.items.length > MAX_ITEMS) this.items.length = MAX_ITEMS;
    this.emit();
  }

  list(): ClipItem[] {
    return [...this.items];
  }

  clear() {
    this.items = [];
    this.last = '';
    this.emit();
  }

  card(): Card | null {
    if (!this.enabled || !this.items.length) return null;
    const top = this.items[0].text.replace(/\s+/g, ' ').slice(0, 32);
    return {
      id: 'clipboard',
      kind: 'clipboard',
      title: `Clipboard (${this.items.length})`,
      note: top,
      held: this.items.slice(0, 5).map((x) => x.text.replace(/\s+/g, ' ').slice(0, 60)),
    };
  }

  emit() {
    if (!this.onChange) return;
    const c = this.card();
    this.onChange(c ? { card: c } : { uncard: 'clipboard' });
  }
}
