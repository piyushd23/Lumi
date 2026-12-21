// Local persistent To-Do & Reminders store (~/.notchpulse/todos.json).
// Zero-LLM fast path for adding, completing, pinning, and listing tasks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BuddyEvent, Card } from './events.ts';

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  pinned?: boolean;
  createdAt: number;
}

const home = () => process.env.LUMI_HOME ?? process.env.MILO_HOME ?? process.env.BOB_HOME ?? path.join(os.homedir(), '.lumi');
const todoFile = () => path.join(home(), 'todos.json');

export class TodoStore {
  private items: TodoItem[] = [];
  private onChange?: (ev: BuddyEvent) => void;

  constructor(onChange?: (ev: BuddyEvent) => void, filePath?: string) {
    this.onChange = onChange;
    this.file = filePath ?? todoFile();
    this.load();
  }

  private file: string;

  private load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (Array.isArray(raw)) this.items = raw.filter((x) => x && typeof x.id === 'string' && typeof x.text === 'string');
    } catch {
      this.items = [];
    }
  }

  private save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.items, null, 2));
    } catch { /* ignore write errors */ }
  }

  list(includeDone = false): TodoItem[] {
    return includeDone ? [...this.items] : this.items.filter((t) => !t.done);
  }

  pinned(): TodoItem | undefined {
    return this.items.find((t) => !t.done && t.pinned) ?? this.items.find((t) => !t.done);
  }

  add(text: string, pin = false): TodoItem {
    const clean = text.trim().slice(0, 140);
    if (pin) this.items.forEach((t) => { t.pinned = false; });
    const item: TodoItem = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      done: false,
      pinned: pin || this.items.filter((t) => !t.done).length === 0,
      createdAt: Date.now(),
    };
    this.items.unshift(item);
    if (this.items.length > 100) this.items.length = 100;
    this.save();
    this.emit();
    return item;
  }

  toggle(idOrQuery: string, forceDone?: boolean): TodoItem | undefined {
    const q = idOrQuery.trim().toLowerCase();
    const item = this.items.find((t) => t.id === idOrQuery)
      ?? this.items.find((t) => !t.done && t.text.toLowerCase().includes(q))
      ?? this.items.find((t) => t.text.toLowerCase().includes(q));
    if (!item) return undefined;
    item.done = forceDone !== undefined ? forceDone : !item.done;
    if (item.done) item.pinned = false;
    this.save();
    this.emit();
    return item;
  }

  pin(idOrQuery: string): TodoItem | undefined {
    const q = idOrQuery.trim().toLowerCase();
    const item = this.items.find((t) => t.id === idOrQuery)
      ?? this.items.find((t) => !t.done && t.text.toLowerCase().includes(q));
    if (!item) return undefined;
    this.items.forEach((t) => { t.pinned = t.id === item.id; });
    this.save();
    this.emit();
    return item;
  }

  remove(id: string): boolean {
    const idx = this.items.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    this.save();
    this.emit();
    return true;
  }

  clearDone(): number {
    const before = this.items.length;
    this.items = this.items.filter((t) => !t.done);
    const removed = before - this.items.length;
    if (removed > 0) { this.save(); this.emit(); }
    return removed;
  }

  card(): Card | null {
    const open = this.list(false);
    if (!open.length) return null;
    const top = this.pinned()!;
    return {
      id: 'todo',
      kind: 'todo',
      title: top.text,
      note: open.length > 1 ? `+${open.length - 1} more task${open.length > 2 ? 's' : ''}` : 'Pinned task',
      held: open.slice(0, 6).map((t) => `${t.pinned ? '★ ' : ''}${t.text}`),
    };
  }

  emit() {
    if (!this.onChange) return;
    const c = this.card();
    this.onChange(c ? { card: c } : { uncard: 'todo' });
  }
}
