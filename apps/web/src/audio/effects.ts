// Every sound effect, made by hand. Recordings replace most of them once they have loaded: see recordings.ts.
import type { Mixer } from './mixer.ts';
import { hiss, horn, tone } from './synth.ts';

export type SoundName =
  | 'steel'
  | 'wood'
  | 'stone'
  | 'fall'
  | 'click'
  | 'order'
  | 'no'
  | 'clash'
  | 'thud'
  | 'arrow'
  | 'cannon'
  | 'boom'
  | 'tree'
  | 'gold'
  | 'build'
  | 'farm'
  | 'fish'
  | 'die'
  | 'ruin'
  | 'roar'
  | 'raptor'
  | 'ptero'
  | 'yes'
  | 'splash'
  | 'trained'
  | 'built'
  | 'tech'
  | 'age'
  | 'alarm'
  | 'call'
  | 'relic'
  | 'chant'
  | 'bell'
  | 'coin'
  | 'win'
  | 'lose';
/** `pan` is from the left (-1) to the right (1). `size` is how big the one who makes it is. `at` is in seconds from now. */
type Effect = (m: Mixer, pan: number, size?: number, at?: number) => void;

export const EFFECTS: Record<SoundName, Effect> = {
  steel: (m) => EFFECTS.yes(m, 0),
  wood: (m) => EFFECTS.yes(m, 0),
  stone: (m, p) => EFFECTS.gold(m, p),
  fall: (m, p) => EFFECTS.roar(m, p, 1.6),
  click: (m) => tone(m, 720, 380, 0.05, 0.14, { type: 'triangle' }),
  order: (m) => {
    tone(m, 330, 262, 0.08, 0.12, { type: 'triangle' });
    hiss(m, 900, 2, 0.04, 0.06);
  },
  no: (m) => tone(m, 150, 110, 0.16, 0.2, { type: 'square', lp: 500 }),
  clash: (m, p) => {
    const f = 1800 + Math.random() * 1400;
    tone(m, f, f * 0.97, 0.16, 0.05, { type: 'square', pan: p });
    tone(m, f * 1.51, f * 1.5, 0.11, 0.035, { type: 'triangle', pan: p });
    hiss(m, 3500, 1, 0.05, 0.1, { pan: p });
  },
  thud: (m, p) => {
    hiss(m, 260, 1, 0.13, 0.3, { type: 'lowpass', pan: p });
    tone(m, 110, 50, 0.14, 0.22, { pan: p });
  },
  arrow: (m, p) => hiss(m, 2600, 2.5, 0.13, 0.13, { f1: 900, pan: p }),
  cannon: (m, p) => {
    tone(m, 120, 32, 0.45, 0.6, { pan: p });
    hiss(m, 700, 0.5, 0.4, 0.42, { type: 'lowpass', f1: 90, pan: p });
  },
  boom: (m, p) => {
    tone(m, 90, 26, 0.6, 0.6, { pan: p });
    hiss(m, 480, 0.5, 0.7, 0.5, { type: 'lowpass', f1: 60, pan: p });
  },
  tree: (m, p) => {
    hiss(m, 900, 3, 0.06, 0.25, { pan: p });
    tone(m, 190, 110, 0.06, 0.14, { type: 'triangle', pan: p });
  },
  gold: (m, p) => {
    tone(m, 2100 + Math.random() * 300, 1900, 0.09, 0.07, { type: 'triangle', pan: p });
    hiss(m, 3200, 3, 0.04, 0.1, { pan: p });
  },
  build: (m, p) => {
    tone(m, 420, 240, 0.05, 0.16, { type: 'square', lp: 900, pan: p });
    hiss(m, 1400, 2, 0.04, 0.14, { pan: p });
  },
  farm: (m, p) => hiss(m, 1500, 1, 0.1, 0.06, { pan: p }),
  fish: (m, p, _size, at = 0) => {
    hiss(m, 1100, 0.8, 0.16, 0.05, { f1: 420, at, pan: p });
    tone(m, 320, 520, 0.06, 0.02, { at: at + 0.05, pan: p });
  },
  die: (m, p) => {
    tone(m, 230, 90, 0.26, 0.13, { type: 'sawtooth', lp: 700, pan: p });
    hiss(m, 300, 1, 0.2, 0.12, { type: 'lowpass', at: 0.1, pan: p });
  },
  ruin: (m, p) => {
    hiss(m, 380, 0.6, 1.2, 0.5, { type: 'lowpass', f1: 70, pan: p });
    for (let i = 0; i < 6; i++) {
      hiss(m, 400 + Math.random() * 900, 3, 0.07, 0.2, { at: 0.1 + Math.random() * 0.8, pan: p });
    }
  },
  roar: (m, p, s = 1) => {
    for (const d of [1, 1.013, 0.5]) {
      tone(m, (150 / s) * d, (62 / s) * d, 0.55 + 0.25 * s, 0.15, {
        type: 'sawtooth',
        a: 0.05,
        lp: 620,
        pan: p,
      });
    }
    hiss(m, 420 / s, 0.8, 0.6, 0.16, { type: 'lowpass', a: 0.05, pan: p });
  },
  raptor: (m, p) => {
    tone(m, 620, 1100, 0.09, 0.08, { type: 'sawtooth', lp: 2200, pan: p });
    tone(m, 1000, 520, 0.15, 0.08, { type: 'sawtooth', at: 0.1, lp: 2000, pan: p });
  },
  ptero: (m, p) => {
    tone(m, 1500, 2300, 0.12, 0.055, { type: 'sawtooth', lp: 4200, pan: p });
    tone(m, 2200, 1200, 0.22, 0.055, { type: 'sawtooth', at: 0.12, lp: 3800, pan: p });
  },
  yes: (m) => {
    const b = 125 + Math.random() * 45;
    tone(m, b, b * 1.18, 0.1, 0.16, { type: 'sawtooth', lp: 780 });
    tone(m, b * 1.1, b * 0.85, 0.16, 0.16, { type: 'sawtooth', at: 0.12, lp: 560 });
  },
  splash: (m, p) => hiss(m, 900, 0.7, 0.3, 0.13, { f1: 300, pan: p }),
  trained: (m) => {
    tone(m, 392, 392, 0.1, 0.09, { type: 'triangle' });
    tone(m, 523, 523, 0.2, 0.09, { type: 'triangle', at: 0.1 });
  },
  built: (m) => {
    [262, 330, 392].forEach((f, i) =>
      tone(m, f, f, 0.25, 0.08, { type: 'triangle', at: i * 0.08 }),
    );
  },
  tech: (m) => [523, 659, 784].forEach((f, i) => tone(m, f, f, 0.4, 0.07, { at: i * 0.1 })),
  age: (m) => horn(m, [196, 261.6, 329.6, 392], 0.13, 0.22),
  alarm: (m) => {
    horn(m, [233, 185, 233, 185], 0.13, 0.2);
  },
  call: (m) => horn(m, [196, 294, 294, 392], 0.13, 0.2),
  relic: (m) => [660, 880, 990, 1320].forEach((f, i) => tone(m, f, f, 0.9, 0.05, { at: i * 0.12 })),
  chant: (m, p) => {
    tone(m, 196, 196, 0.7, 0.05, { type: 'triangle', a: 0.15, pan: p });
    tone(m, 294, 294, 0.7, 0.04, { type: 'triangle', a: 0.2, pan: p });
  },
  bell: (m) => {
    for (let i = 0; i < 3; i++) {
      for (const [k, v] of [
        [1, 0.15],
        [2.76, 0.07],
        [5.4, 0.03],
      ]) {
        tone(m, 440 * k, 440 * k, 1 / k + 0.3, v, { at: i * 0.42 });
      }
    }
  },
  coin: (m) => {
    tone(m, 1760, 1760, 0.1, 0.07);
    tone(m, 2350, 2350, 0.18, 0.07, { at: 0.06 });
  },
  win: (m) => horn(m, [196, 247, 294, 392, 494], 0.14, 0.28),
  lose: (m) => horn(m, [220, 208, 196, 147], 0.13, 0.4),
};
