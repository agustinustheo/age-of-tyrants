// Playing a sound effect.
import type { SoundName } from './effects.ts';
import { EFFECTS } from './effects.ts';
import { theMixer, volume } from './mixer.ts';
import { scene, tunesWork } from './music.ts';
import { playRecording } from './recordings.ts';

/** Milliseconds between two of the same kind, 40 for those that are not here. */
const GAP: Partial<Record<SoundName, number>> = {
  fall: 300,
  raptor: 160,
  ptero: 260,
  steel: 90,
  stone: 130,
  clash: 60,
  arrow: 55,
  tree: 130,
  gold: 130,
  build: 130,
  farm: 200,
  fish: 380,
  thud: 70,
  die: 70,
  boom: 80,
  cannon: 80,
  roar: 260,
  chant: 600,
  alarm: 5000,
  splash: 120,
};
const last: Partial<Record<SoundName, number>> = {};

/** `at` is in seconds from now. */
export function play(k: SoundName, pan = 0, size?: number, at = 0): void {
  const tune = k === 'win' || k === 'lose';
  if (tune) {
    scene(k);
  }
  const m = theMixer();
  if (!m || m.ctx.state !== 'running' || volume.fx < 0.01) {
    return;
  }
  const t = performance.now();
  if (t - (last[k] ?? -1e9) < (GAP[k] ?? 40)) {
    return;
  }
  last[k] = t;
  if (!playRecording(m, k, pan, size, at) && !(tune && tunesWork())) {
    EFFECTS[k](m, pan, size, at);
  }
}
