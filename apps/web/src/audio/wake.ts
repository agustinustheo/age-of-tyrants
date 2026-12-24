// Turns the sound on.
import { openMixer, theMixer } from './mixer.ts';
import { startMusic } from './music.ts';
import { loadRecordings } from './recordings.ts';

/** Call this from a click: before one, browsers allow no sound. */
export function wake(): void {
  const open = theMixer();
  if (open) {
    if (open.ctx.state === 'suspended') {
      void open.ctx.resume();
    }
    return;
  }
  const m = openMixer();
  if (m) {
    void loadRecordings(m);
    startMusic(m);
  }
}
