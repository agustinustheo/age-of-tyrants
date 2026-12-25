// A hash of a map, and of a table of the game's data.
import * as sim from '../../src/index.ts';
import { canonical, hashText } from './trace.ts';

const hash = (v: unknown) => hashText(canonical(v)).toString(36);

/** `name` is kind-size-players-seed, with the number of its rules behind it from the second ones on. */
export function mapHash(name: string): string {
  const [kind, size, players, seed, land] = name.split('-');
  const m = sim.generateMap(
    kind as sim.MapId,
    +size,
    +players,
    +seed,
    land ? (+land as sim.LandRules) : undefined,
  );
  return hash({ ...m, ter: [...m.ter], hgt: [...m.hgt] });
}
export const tableHash = (name: string): string => hash((sim as Record<string, unknown>)[name]);
