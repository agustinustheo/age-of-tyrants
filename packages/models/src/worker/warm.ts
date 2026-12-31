// Sculpting and painting a dinosaur takes a few tenths of a second, so workers prepare them ahead of
// time. Anything asked for before it is ready, or where workers are not allowed, is made on the spot.
import type { UnitModel } from '../library.ts';
import { hasUnit, putUnit } from '../library.ts';
import { U, wearLivery } from '../material/uniforms.ts';
import type { Made, Wanted } from './messages.ts';

export const BEASTS: readonly UnitModel[] = [
  'proto',
  'dryo',
  'pachy',
  'wildRaptor',
  'flanker',
  'marshRanger',
  'duneRunner',
  'skyback',
  'tideRider',
  'breacher',
  'royalGuard',
  'spinethrower',
  'powderback',
  'skylancer',
  'shadeAgent',
  'jadeCrest',
  'frostclaw',
  'riverReaper',
  'tyrantRider',
  'siegeWarden',
  'skybomber',
  'stormQuetzal',
  'boneTyrant',
  // upgrades come later in a battle
  'flanker2',
  'royalGuard2',
  'breacher2',
  'spinethrower2',
  'flanker3',
  'duneRunner2',
  'skylancer2',
  'tyrantRider2',
  'shadeAgent2',
  'siegeWarden2',
  'boneTyrant2',
  'frostclaw2',
  'riverReaper2',
  'jadeCrest2',
  'stormQuetzal2',
];

const done = (t: Wanted): boolean => (t === '@people' ? !!U.uPpl.value : hasUnit(t));

/** `failed` hears about a worker that does not run. The models are then made on the spot. */
export function warm(n = 2, failed?: (e: unknown) => void): void {
  const queue: Wanted[] = ['@people', ...BEASTS];
  for (let i = 0; i < n; i++) {
    try {
      const w = new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
      const next = () => {
        let t = queue.shift();
        while (t && done(t)) {
          t = queue.shift();
        }
        if (t) {
          w.postMessage(t);
        } else {
          w.terminate();
        }
      };
      w.onerror = (e) => {
        e.preventDefault();
        w.terminate();
        failed?.(e);
      };
      w.onmessage = ({ data: made }: MessageEvent<Made>) => {
        if ('livery' in made) {
          wearLivery(made.livery);
        } else {
          putUnit(made.type, made);
        }
        next();
      };
      next();
    } catch (e) {
      failed?.(e);
      return;
    }
  }
}
