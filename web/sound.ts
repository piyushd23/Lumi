import type { State } from '../server/events';

// Tiny synthesized chimes (no audio files). Frequencies in Hz, played in sequence.
const TUNES: Partial<Record<State, number[]>> = {
  needs_attention: [880, 1175],
  done: [660, 880, 1320],
  failed: [330, 247],
};

let ctx: AudioContext | undefined;

export function chime(state: State) {
  const notes = TUNES[state];
  if (!notes) return;
  ctx ??= new AudioContext();
  notes.forEach((f, i) => {
    const t = ctx!.currentTime + i * 0.11;
    const osc = ctx!.createOscillator(), gain = ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  });
}

export type FocusSound = 'off' | 'brown' | 'rain' | 'lofi';
let ambientStop: (() => void) | undefined;
let currentSound: FocusSound = 'off';

/** Lightweight procedural focus soundscape using Web Audio API (zero network, minimal CPU). */
export function setFocusSound(mode: FocusSound) {
  if (mode === currentSound) return;
  ambientStop?.();
  ambientStop = undefined;
  currentSound = mode;
  if (mode === 'off') return;

  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(mode === 'lofi' ? 0.06 : 0.12, ctx.currentTime + 0.8);
  master.connect(ctx.destination);

  const stops: (() => void)[] = [];

  if (mode === 'brown' || mode === 'rain') {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = mode === 'brown' ? (last + 0.02 * white) / 1.02 : (last + 0.08 * white) / 1.08;
      data[i] = last * (mode === 'brown' ? 3.2 : 1.6);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = mode === 'brown' ? 'lowpass' : 'bandpass';
    filter.frequency.value = mode === 'brown' ? 380 : 1200;
    src.connect(filter).connect(master);
    src.start();
    stops.push(() => { try { src.stop(); src.disconnect(); } catch {} });
  } else if (mode === 'lofi') {
    // Warm gentle drone chord (Cmaj7: C3, E3, G3, B3)
    for (const freq of [130.81, 164.81, 196.0, 246.94]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      osc.connect(lp).connect(master);
      osc.start();
      stops.push(() => { try { osc.stop(); osc.disconnect(); } catch {} });
    }
  }

  ambientStop = () => {
    try {
      master.gain.setTargetAtTime(0.0001, ctx!.currentTime, 0.15);
      setTimeout(() => { stops.forEach((s) => s()); master.disconnect(); }, 350);
    } catch { stops.forEach((s) => s()); }
  };
}
