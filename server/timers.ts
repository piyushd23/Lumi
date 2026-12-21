// Multiple named countdown timers (zero-LLM): "set a 10 min tea timer", "timer 5m".
import type { BuddyEvent, Card } from './events.ts';

export interface NamedTimer {
  id: string;
  label: string;
  endsAt: number;
  handle: NodeJS.Timeout;
}

export class TimerManager {
  private timers = new Map<string, NamedTimer>();
  private onEvent: (ev: BuddyEvent) => void;

  constructor(onEvent: (ev: BuddyEvent) => void) {
    this.onEvent = onEvent;
  }

  start(label: string, ms: number): NamedTimer {
    const clean = (label || 'Timer').trim().slice(0, 32);
    const id = `timer:${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    this.cancel(id, false);
    const endsAt = Date.now() + ms;
    const handle = setTimeout(() => {
      this.timers.delete(id);
      this.onEvent({ uncard: id });
      this.onEvent({ state: 'done', session: 'ambient', bubble: `${clean} is up!`, icon: 'clock' });
    }, ms);
    handle.unref?.();
    const timer: NamedTimer = { id, label: clean, endsAt, handle };
    this.timers.set(id, timer);
    this.onEvent({ card: this.toCard(timer) });
    return timer;
  }

  cancel(idOrQuery: string, notify = true): boolean {
    const q = idOrQuery.trim().toLowerCase();
    const match = this.timers.get(idOrQuery)
      ?? [...this.timers.values()].find((t) => t.label.toLowerCase().includes(q));
    if (!match) return false;
    clearTimeout(match.handle);
    this.timers.delete(match.id);
    if (notify) this.onEvent({ uncard: match.id });
    return true;
  }

  cancelAll() {
    for (const t of this.timers.values()) {
      clearTimeout(t.handle);
      this.onEvent({ uncard: t.id });
    }
    this.timers.clear();
  }

  list(): { id: string; label: string; endsAt: number }[] {
    return [...this.timers.values()].map(({ id, label, endsAt }) => ({ id, label, endsAt }));
  }

  cards(): Card[] {
    return [...this.timers.values()].map((t) => this.toCard(t));
  }

  private toCard(t: NamedTimer): Card {
    return { id: t.id, kind: 'timer', title: t.label, at: t.endsAt };
  }
}
