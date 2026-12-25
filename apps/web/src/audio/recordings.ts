// Recorded sound effects, all public domain: see audio/CREDITS.md in packages/assets.
import { sound } from '@tyrants/assets';
import { telemetry } from '../telemetry/telemetry.ts';
import type { SoundName } from './effects.ts';
import type { Mixer } from './mixer.ts';
import { outlet } from './synth.ts';

type Recorded = readonly [takes: number, loudness: number, wander: number];
/** How many takes there are, how loud they are, and how far the pitch may wander. */
export const RECORDED: Partial<Record<SoundName, Recorded>> = {
  clash: [5, 0.5, 0.12],
  thud: [3, 0.6, 0.12],
  arrow: [3, 0.3, 0.15],
  cannon: [2, 0.8, 0.06],
  boom: [2, 0.8, 0.08],
  tree: [4, 0.42, 0.1],
  gold: [3, 0.3, 0.1],
  stone: [2, 0.36, 0.1],
  build: [3, 0.32, 0.1],
  farm: [2, 0.16, 0.15],
  fish: [4, 0.15, 0.12],
  die: [4, 0.42, 0.1],
  roar: [4, 0.75, 0.08],
  fall: [1, 0.8, 0.08],
  raptor: [4, 0.36, 0.1],
  ptero: [2, 0.34, 0.1],
  ruin: [2, 0.8, 0.06],
  splash: [1, 0.35, 0.1],
  coin: [2, 0.35, 0.05],
  steel: [4, 0.28, 0.1],
  wood: [2, 0.3, 0.1],
  bell: [1, 0.6, 0],
  built: [1, 0.45, 0.03],
};
/** What has loaded so far. */
const tapes: Partial<Record<SoundName, AudioBuffer[]>> = {};
/** The take that was played last. */
const prior: Partial<Record<SoundName, number>> = {};
/** Playing now, and the most there may be. */
let busy = 0;
const MOST = 20;

/** Loads every recording, one kind after the other. */
export async function loadRecordings(m: Mixer): Promise<void> {
  for (const [k, [takes]] of Object.entries(RECORDED) as [SoundName, Recorded][]) {
    await Promise.all(
      Array.from({ length: takes }, async (_, i) => {
        try {
          const r = await fetch(sound(`${k}${i + 1}`));
          if (!r.ok) {
            return;
          }
          const b = await r.arrayBuffer();
          const d = await new Promise<AudioBuffer>((done, fail) => {
            void m.ctx.decodeAudioData(b, done, fail);
          });
          (tapes[k] ??= []).push(d);
        } catch (e) {
          // the sound made by hand stands in
          telemetry.report(e, { where: 'sounds', level: 'warning' });
        }
      }),
    );
  }
}

/** False when there is no recording (yet). */
export function playRecording(m: Mixer, k: SoundName, pan: number, size?: number, at = 0): boolean {
  const takes = tapes[k];
  const about = RECORDED[k];
  if (!takes || !about) {
    return false;
  }
  if (k === 'bell') {
    for (let i = 0; i < 3; i++) {
      start(m, k, takes, about, pan, 1, i * 0.55);
    }
  } else if (busy < MOST) {
    start(m, k, takes, about, pan, size, at);
  }
  return true;
}

function start(
  m: Mixer,
  k: SoundName,
  takes: readonly AudioBuffer[],
  [, loudness, wander]: Recorded,
  pan: number,
  size = 1,
  at = 0,
): void {
  let i = (Math.random() * takes.length) | 0;
  if (takes.length > 1 && i === prior[k]) {
    i = (i + 1) % takes.length;
  }
  prior[k] = i;
  const s = m.ctx.createBufferSource();
  const g = outlet(m, pan);
  s.buffer = takes[i];
  s.playbackRate.value = (1 + (Math.random() - 0.5) * 2 * wander) / size ** 0.45;
  g.gain.value = loudness * (0.85 + Math.random() * 0.3);
  s.connect(g);
  busy++;
  s.onended = () => {
    busy--;
  };
  s.start(m.ctx.currentTime + at);
}
