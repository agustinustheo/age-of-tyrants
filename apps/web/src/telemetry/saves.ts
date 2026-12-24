// Reports what goes wrong with saved battles. The player is told by the screens.
import type { Trouble } from '../saves/record.ts';
import { SaveError } from '../saves/record.ts';
import { telemetry } from './telemetry.ts';

/** What players run into with a sound game, such as a file that is something else. */
const USUAL: ReadonlySet<Trouble> = new Set<Trouble>(['gone', 'newer', 'foreign', 'large']);

export function savesFailed(e: unknown): void {
  if (e instanceof SaveError && USUAL.has(e.why)) {
    console.warn(e);
    return;
  }
  // the first error says more than the one that was made of it
  const first = e instanceof SaveError && e.cause ? e.cause : e;
  telemetry.report(first, { where: 'saved battles', level: 'warning' });
}
