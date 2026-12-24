// The page's own beat, which keeps going while the page is out of sight.
import { workerFailed } from '../telemetry/start.ts';

const EVERY = 50;

export function startBeat(beat: () => void): void {
  const plain = () => setInterval(beat, EVERY);
  try {
    const t = new Worker(new URL('./ticker.ts', import.meta.url));
    t.onmessage = beat;
    t.onerror = (e) => {
      workerFailed(e);
      t.terminate();
      plain();
    };
  } catch (e) {
    workerFailed(e);
    plain();
  }
}
