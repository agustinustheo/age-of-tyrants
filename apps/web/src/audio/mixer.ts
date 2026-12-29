// Where all sound goes: one audio context, with a volume for effects and one for music.
import type { Volume } from '../page/storage.ts';
import { readVolume, writeVolume } from '../page/storage.ts';

export interface Mixer {
  ctx: AudioContext;
  fx: GainNode;
  music: GainNode;
  /** A second of white noise. */
  noise: AudioBuffer;
}
let mixer: Mixer | null = null;
export const theMixer = (): Mixer | null => mixer;

export const volume: Volume = readVolume();
/** How loud each is at full volume. */
const FULL: Volume = { fx: 0.9, music: 1.1 };

export function setVolume(k: keyof Volume, v: number): void {
  volume[k] = v;
  mixer?.[k].gain.setTargetAtTime(v * FULL[k], mixer.ctx.currentTime, 0.05);
  writeVolume(volume);
}

/** Browsers only allow this from a click. */
export function openMixer(): Mixer | null {
  const Context =
    window.AudioContext ||
    (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) {
    return null;
  }
  try {
    const ctx = new Context();
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -16;
    out.connect(ctx.destination);
    const fx = ctx.createGain();
    const music = ctx.createGain();
    fx.connect(out);
    music.connect(out);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    mixer = { ctx, fx, music, noise };
    setVolume('fx', volume.fx);
    setVolume('music', volume.music);
    return mixer;
  } catch {
    return null;
  }
}
