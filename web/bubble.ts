import type { State } from '../server/events';

// Line icons (24×24, stroked white) for the badge at the start of each message.
const ICONS: Partial<Record<State, string>> = {
  listening: 'M6 12h.01M12 12h.01M18 12h.01',                                   // … (heard you)
  working: 'M5 19h3.5L18.5 9 15 5.5 5 15.5V19zM13 7.5l3.5 3.5',                 // pencil
  done: 'M5.5 12.5l4 4L18.5 7.5',                                               // check
  needs_attention: 'M12 5.5v8M12 18.5h.01',                                     // !
  failed: 'M7.5 7.5l9 9M16.5 7.5l-9 9',                                          // ×
  sleep: 'M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z',                       // moon
  dance: 'M9.5 17V6.5l9-2V15M9.5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM18.5 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0z', // music
};
const SVG = 'http://www.w3.org/2000/svg';

// Icons an event names (BuddyEvent.icon): bolt = done instantly, no model; the rest are ambient reminders.
const NAMED = {
  bolt: 'M13 3.5 6 13h5.5L10.5 20.5 18 11h-5.5z',
  clock: 'M12 19.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 8v4l2.5 2',   // a meeting
  glass: 'M7 5h10l-1.2 14h-7.6zM7.4 9.5h9.2',                               // water break
  figure: 'M12 5.5h.01M7 9l5 1.5L17 9M12 10.5V15l-2.5 4.5M12 15l2.5 4.5',  // stretch break
  moon: 'M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z',                      // bedtime
  note: 'M9.5 17V6.5l9-2V15M9.5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM18.5 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0z', // the song playing
  timer: 'M12 20a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 9.5V13M10 3.5h4',      // focus
  mic: 'M12 4.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V7A2.5 2.5 0 0 0 12 4.5zM7 11.5a5 5 0 0 0 10 0M12 16.5v3', // dictating
};
// Working: the bubble's first word says what kind of work, so the icon follows it (pencil otherwise).
const WORK: [RegExp, string][] = [
  [/^(reading|searching)\b/, 'M10.5 16a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM15 15l4.5 4.5'],                        // magnifier
  [/^running\b/, 'M5.5 7.5 10 12l-4.5 4.5M12.5 17h6'],                                                                // terminal prompt
  [/^calling\b/, 'M12 4.5l1.6 4.4 4.4 1.6-4.4 1.6L12 16.5l-1.6-4.4L6 10.5l4.4-1.6zM18 16l.6 1.4L20 18l-1.4.6L18 20l-.6-1.4L16 18l1.4-.6z'], // sparkles
];
const iconFor = (text: string, state?: State, icon?: keyof typeof NAMED) => icon ? NAMED[icon]
  : state === 'working' ? WORK.find(([re]) => re.test(text))?.[1] ?? ICONS.working!
  : (state && ICONS[state]) || 'M12 12h.01';

/** Message = coloured badge (session colour, state icon) + text (+ small grey meta). Text goes in via textContent, never HTML. */
export type BubbleIcon = keyof typeof NAMED;
export function fillBubble(el: HTMLElement, text: string, color: string, state?: State, meta?: string, icon?: keyof typeof NAMED) {
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.style.setProperty('--dot', color);
  if (icon === 'note') {
    const eq = document.createElement('span');
    eq.className = 'eq';
    for (let i = 0; i < 4; i++) eq.append(document.createElement('i'));
    badge.append(eq);
  } else {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', iconFor(text, state, icon));
    svg.append(path);
    badge.append(svg);
  }
  const tx = document.createElement('span');
  tx.className = 'tx';
  tx.append(Object.assign(document.createElement('span'), { textContent: text }));
  el.replaceChildren(badge, tx);
  if (meta) el.append(Object.assign(document.createElement('small'), { className: 'meta', textContent: meta }));
}

/** Text wider than maxWidth scrolls to its end and back (index.html .tx.scroll) instead of being cut off. */
export function scrollIfLong(el: HTMLElement, maxWidth: number) {
  const tx = el.querySelector<HTMLElement>('.tx'), inner = tx?.firstElementChild as HTMLElement | null;
  if (!tx || !inner) return;
  const meta = el.querySelector<HTMLElement>('.meta');
  const over = inner.offsetWidth - (maxWidth - (meta ? meta.offsetWidth + 8 : 0));
  tx.classList.toggle('scroll', over > 0);
  tx.style.setProperty('--shift', `${-Math.max(0, over)}px`);
  tx.style.setProperty('--scroll-s', `${Math.max(4, over / 25 + 3)}s`);   // ~25 px/s, plus the pauses at each end
}
