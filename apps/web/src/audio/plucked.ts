// The music when its files cannot be had: a slow plucked modal tune over a drone. It wanders, rests, and grows drums in
// battle.
import type { Mixer } from './mixer.ts';
import { volume } from './mixer.ts';
import { envelope, tone } from './synth.ts';

export function playPlucked(m: Mixer, heat: { v: number }): void {
  const scale = [0, 2, 3, 5, 7, 9, 10];
  const root = 146.83;
  let pos = 4;
  let bar = 0;
  let mode = 0;
  const { ctx, music: mus } = m;
  const beat = 0.42;
  const pluck = (f: number, at: number, v: number) => {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const l = ctx.createBiquadFilter();
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.value = f;
    o2.frequency.value = f * 1.002;
    l.type = 'lowpass';
    l.frequency.setValueAtTime(2600, t);
    l.frequency.exponentialRampToValueAtTime(420, t + 0.5);
    envelope(g, t, 0.006, v, 1.1);
    o.connect(l);
    o2.connect(l);
    l.connect(g);
    g.connect(mus);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.2);
    o2.stop(t + 1.2);
  };
  const drum = (at: number, f: number, v: number) => tone(m, f, f * 0.45, 0.28, v, { at, to: mus });
  const note = (d: number) =>
    root * 2 ** ((scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7)) / 12);
  const step = () => {
    setTimeout(step, beat * 8 * 1000);
    if (ctx.state !== 'running' || volume.music < 0.01 || document.hidden) {
      return;
    }
    heat.v *= 0.8;
    const war = heat.v > 4;
    if (bar++ % 8 === 0) {
      mode = Math.random() < 0.5 ? 0 : 3;
    }
    const deg = [0, 3, 4, 0, 5, 3, 4, 0][bar % 8] + mode;
    for (const [k, v] of [
      [0.5, 0.16],
      [0.75, 0.08],
      [1, 0.05],
    ]) {
      tone(m, note(deg) * k, note(deg) * k, beat * 7.6, v, { type: 'triangle', a: 0.7, to: mus });
    }
    if (bar % 8 !== 7 || war) {
      for (let i = 0; i < 8; i++) {
        if (Math.random() < (i % 2 ? 0.42 : 0.78)) {
          pos += Math.round((Math.random() - 0.5) * 4);
          pos = Math.max(2, Math.min(11, pos));
          if (i === 0) {
            pos = 7 + (deg % 7);
          }
          pluck(note(pos), i * beat, 0.1 + Math.random() * 0.05);
        }
      }
    }
    if (war || bar % 4 > 1) {
      for (let i = 0; i < 8; i++) {
        if (i % 4 === 0 || (war && i % 4 !== 1) || Math.random() < 0.12) {
          drum(i * beat, i % 4 ? 150 : 88, war ? 0.4 : 0.2);
        }
      }
    }
  };
  step();
}
