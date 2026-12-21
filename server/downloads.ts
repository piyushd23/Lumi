// Lightweight ~/Downloads watcher: notifies in the notch when a new file finishes downloading.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BuddyEvent } from './events.ts';

const IN_PROGRESS = /\.(crdownload|download|part|tmp)$/i;

export class DownloadsWatcher {
  private watcher?: fs.FSWatcher;
  private seen = new Set<string>();
  private enabled = true;
  private onEvent: (ev: BuddyEvent) => void;
  private dir: string;

  constructor(onEvent: (ev: BuddyEvent) => void, dir = path.join(os.homedir(), 'Downloads')) {
    this.onEvent = onEvent;
    this.dir = dir;
  }

  start() {
    if (this.watcher || !fs.existsSync(this.dir)) return;
    try {
      for (const f of fs.readdirSync(this.dir)) this.seen.add(f);
      this.watcher = fs.watch(this.dir, (_event, filename) => {
        if (!this.enabled || !filename || filename.startsWith('.') || IN_PROGRESS.test(filename)) return;
        if (this.seen.has(filename)) return;
        const full = path.join(this.dir, filename);
        try {
          const st = fs.statSync(full);
          if (!st.isFile()) return;
          this.seen.add(filename);
          if (this.seen.size > 500) this.seen.clear();
          const short = filename.length > 24 ? filename.slice(0, 21) + '…' : filename;
          this.onEvent({
            session: 'ambient',
            state: 'done',
            bubble: `downloaded ${short}`,
            card: {
              id: `dl:${filename}`,
              kind: 'download',
              title: filename,
              note: `${Math.max(1, Math.round(st.size / 1024))} KB · click to open`,
              url: full,
            },
          });
        } catch { /* file moved or still locked */ }
      });
    } catch { /* permission or missing dir */ }
  }

  setEnabled(on: boolean) {
    this.enabled = on;
  }

  stop() {
    this.watcher?.close();
    this.watcher = undefined;
  }
}
