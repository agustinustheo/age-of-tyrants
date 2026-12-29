// Battles for the tests of exact copies, and a look at every place where two of them differ.
import type { BattleConfig, FactionId, MapId, MapSizeId } from '../../src/index.ts';
import { FACTIONS, landFor, readCopy, World } from '../../src/index.ts';
import { freshFields } from '../../src/ways.ts';

const SIDES = Object.keys(FACTIONS) as FactionId[];
export const battle = (
  map: MapId,
  seed: number,
  players: number,
  people = 0,
  size: MapSizeId = 'small',
): BattleConfig => ({
  map,
  ...landFor(size, players - 1),
  seed,
  popCap: 150,
  start: 'high',
  players: Array.from({ length: players }, (_, i) => ({
    name: `P${i} <b>`,
    faction: SIDES[(seed + i * 3) % 8],
    color: '#fff',
    ai: i < people ? null : ('hard' as const),
  })),
});
export const steps = (w: World, n: number) => {
  for (let i = 0; i < n; i++) {
    w.step();
    w.ev.length = 0;
  }
};

/** What a copy does not have to repeat: it is worked out again before anyone needs it, or only seen. */
const LEFT_OUT = new Set(
  'ev px pz v head cellTeam usedCells usedCount nxt BC bHead bCellTeam bNxt bVer bGridVer bVis circles budget heap stack _s _t'.split(
    ' ',
  ),
);
const SEARCH = ['g', 'f', 'from', 'seen', 'done', 'gen', 'exp', 'partial'];

/** Every place where two worlds differ. It also names numbers that text cannot hold. */
export function differences(a: unknown, b: unknown, at = 'world'): string[] {
  if (typeof a === 'number' && !Number.isFinite(a)) {
    return [`${at} is ${a}`];
  }
  if (
    Object.is(a, b) ||
    (a === 0 && b === 0) ||
    (a ?? b ?? null) === null ||
    typeof a === 'function'
  ) {
    return [];
  }
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) {
    return [`${at}: ${String(a)} and ${String(b)}`];
  }
  if (ArrayBuffer.isView(a)) {
    const [x, y] = [a as Uint8Array, b as Uint8Array];
    return x.length === y.length && x.every((v, i) => v === y[i]) ? [] : [at];
  }
  if (a instanceof Map || a instanceof Set) {
    const list = (m: unknown) => {
      const all: unknown[] = [...(m as Set<unknown>)];
      return a instanceof Map ? all.sort((p, q) => (p as number[])[0] - (q as number[])[0]) : all;
    };
    return differences(list(a), list(b), at);
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const nav = at.endsWith('.nav');
  const field = at.includes('.nav.fields');
  return [...keys]
    .filter((k) => !LEFT_OUT.has(k) && !(nav && SEARCH.includes(k)) && !(field && k === 'nav'))
    .flatMap((k) => differences((a as never)[k], (b as never)[k], `${at}.${k}`).slice(0, 5));
}

/** Someone else's world, from a copy that was sent as text. */
export const viaText = (w: World): World => {
  w.nav.fields = freshFields(w.nav, w.tick); // as before every search

  const again = new World(w.cfg);
  const copy = readCopy(JSON.parse(JSON.stringify(w.copy())), again);
  if (!copy) {
    throw new Error('the copy was refused');
  }
  again.paste(copy);
  again.ev.length = 0;
  return again;
};
