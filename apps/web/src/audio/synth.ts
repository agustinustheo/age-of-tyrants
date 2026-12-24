// Sounds made by hand: tones and noise that swell and fade.
import type { Mixer } from './mixer.ts';

/** From silence to v in a seconds, and back in d. */
export function envelope(g: GainNode, t: number, a: number, v: number, d: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

/** A gain that goes to the output, from the left (-1) to the right (1). */
export function outlet(m: Mixer, pan: number, to: AudioNode = m.fx): GainNode {
  const g = m.ctx.createGain();
  if (pan && m.ctx.createStereoPanner) {
    const p = m.ctx.createStereoPanner();
    p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    g.connect(p);
    p.connect(to);
  } else {
    g.connect(to);
  }
  return g;
}

interface Shape {
  /** Seconds from now, and seconds to full loudness. */
  at?: number;
  a?: number;
  pan?: number;
}
interface ToneShape extends Shape {
  type?: OscillatorType;
  to?: AudioNode;
  /** Muffles what is above this frequency. */
  lp?: number;
}
/** A note from frequency f0 to f1. */
export function tone(
  m: Mixer,
  f0: number,
  f1: number,
  dur: number,
  v: number,
  { type = 'sine', at = 0, a = 0.005, pan = 0, to, lp }: ToneShape = {},
): void {
  const t = m.ctx.currentTime + at;
  const o = m.ctx.createOscillator();
  const g = outlet(m, pan, to);
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  envelope(g, t, a, v, dur);
  if (lp) {
    const f = m.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f);
    f.connect(g);
  } else {
    o.connect(g);
  }
  o.start(t);
  o.stop(t + dur + a + 0.05);
}

interface HissShape extends Shape {
  type?: BiquadFilterType;
  /** The frequency it ends on. */
  f1?: number;
}
/** Noise around frequency f. A higher q makes it narrower. */
export function hiss(
  m: Mixer,
  f: number,
  q: number,
  dur: number,
  v: number,
  { type = 'bandpass', at = 0, a = 0.003, pan = 0, f1 }: HissShape = {},
): void {
  const t = m.ctx.currentTime + at;
  const s = m.ctx.createBufferSource();
  const b = m.ctx.createBiquadFilter();
  const g = outlet(m, pan);
  s.buffer = m.noise;
  b.type = type;
  b.frequency.setValueAtTime(f, t);
  if (f1) {
    b.frequency.exponentialRampToValueAtTime(f1, t + dur);
  }
  b.Q.value = q;
  envelope(g, t, a, v, dur);
  s.connect(b);
  b.connect(g);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + a + 0.05);
}

/** Notes blown on a horn, the last one long. */
export function horn(m: Mixer, notes: readonly number[], v: number, step = 0.2): void {
  notes.forEach((n, i) => {
    for (const [k, w] of [
      [1, 1],
      [2.003, 0.4],
      [3.01, 0.18],
    ]) {
      tone(m, n * k, n * k * 1.004, i === notes.length - 1 ? 0.9 : step * 1.1, v * w, {
        type: 'sawtooth',
        at: i * step,
        a: 0.04,
        lp: 900 + n * 2,
      });
    }
  });
}
