// Whether something that came out of storage or a file is a battle this version can open. A file may come from anyone,
// so nothing about it is taken for granted: after this, World can load it and the page can show what is in it.
import { BUILDINGS } from './data/buildings.ts';
import { FACTIONS } from './data/factions.ts';
import type { StartId } from './data/ids.ts';
import { LANDS } from './data/land.ts';
import { DIFFICULTY, MAPS } from './data/rules.ts';
import { TECHS } from './data/techs.ts';
import { UNITS } from './data/units.ts';
import { SAVE_FORMAT } from './save.ts';
import type { Aid, Fleet, Focus, ResourceType, SavedWorld } from './types.ts';

/** Made by a version of the game that knows more than this one, or not a whole battle. */
export type SaveFault = 'newer' | 'damaged';

type Fields = Record<string, unknown>;
type Check = (v: unknown) => boolean;

const RESOURCES: Record<ResourceType, 1> = {
  tree: 1,
  berry: 1,
  gold: 1,
  stone: 1,
  fish: 1,
  carcass: 1,
  relic: 1,
};
const FOCUS: Record<Focus, 1> = { balanced: 1, f: 1, w: 1, g: 1, s: 1 };
const STARTS: Record<StartId, 1> = { standard: 1, high: 1, tyrant: 1 };
const AID: Record<Aid['step'], 1> = { go: 1, stay: 1, home: 1 };
const FLEET: Record<Fleet['step'], 1> = { rest: 1, guard: 1, escort: 1, hunt: 1, home: 1 };
/** Most tiles along one side, and most players. No battle comes near either. */
const WIDEST = 400;
const MOST_PLAYERS = 12;

/** A name that is not in the table: this version does not know it. */
class Unknown extends Error {}

const isFields = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const isText: Check = (v) => typeof v === 'string';
const flag: Check = (v) => typeof v === 'boolean' || v === 0 || v === 1;
const whole =
  (a: number, b: number): Check =>
  (v) =>
    Number.isInteger(v) && (v as number) >= a && (v as number) <= b;
const id = whole(0, 0x7fffffff);
const maybe =
  (check: Check): Check =>
  (v) =>
    v === undefined || v === null || check(v);
const list =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check);
const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    isFields(v) && Object.entries(fields).every(([k, check]) => check(v[k]));
const oneOf =
  (table: object): Check =>
  (v) => {
    if (typeof v !== 'string') {
      return false;
    }
    if (!Object.hasOwn(table, v)) {
      throw new Unknown(v);
    }
    return true;
  };

const unitId = oneOf(UNITS);
const techId = oneOf(TECHS);
/** How many of each unit. */
const counts: Check = (v) =>
  isFields(v) && Object.entries(v).every(([type, n]) => unitId(type) && num(n));
const color: Check = (v) => typeof v === 'string' && /^#([0-9a-f]{3}){1,2}$/i.test(v);
const name: Check = (v) => typeof v === 'string' && v.length <= 40;
const job: Check = (v) =>
  isFields(v) && num(v.t) && isFields(v.c) && (v.k === 'u' ? unitId : techId)(v.id);
/** Most points of a way: across the widest map and back. */
const LONGEST_WAY = 400;
const spot: Check = (v) => Array.isArray(v) && v.length === 2 && v.every(num);
const order = shape({
  t: isText,
  id: maybe(id),
  x: maybe(num),
  z: maybe(num),
  v: maybe(num),
  v0: maybe(num),
  wait: maybe(num),
  go: maybe(num),
  way: maybe((v) => list(spot)(v) && (v as unknown[]).length <= LONGEST_WAY),
});

const CONFIG = shape({
  map: oneOf(MAPS),
  size: whole(40, WIDEST),
  land: (v) => v === undefined || oneOf(LANDS)(String(v)),
  seed: num,
  players: (v) =>
    Array.isArray(v) &&
    v.length <= MOST_PLAYERS &&
    v.every(
      shape({
        name,
        faction: oneOf(FACTIONS),
        color,
        team: maybe(num),
        ai: maybe(oneOf(DIFFICULTY)),
      }),
    ),
  start: maybe(oneOf(STARTS)),
  popCap: maybe(num),
  speed: maybe(num),
});

const PLAYER: Record<string, Check> = {
  age: whole(0, 3),
  techs: list(techId),
  dead: maybe(flag),
  ai: maybe(
    shape({
      home: shape({ x: num, z: num }),
      cd: isFields,
      ferries: maybe(
        list(shape({ ship: id, crew: list(id), x: num, z: num, step: isText, t: num })),
      ),
      hands: maybe(shape({ left: num, t: num, next: maybe(isText) })),
      began: maybe(num),
      plan: maybe(
        shape({
          kind: isText,
          size: num,
          x: maybe(num),
          z: maybe(num),
          until: maybe(num),
          asked: maybe(num),
        }),
      ),
      pact: maybe(
        shape({
          by: id,
          since: id,
          foe: whole(1, MOST_PLAYERS),
          go: num,
          strike: num,
          x: maybe(num),
          z: maybe(num),
        }),
      ),
      joined: maybe(num),
      watch: maybe(
        list(shape({ to: whole(1, MOST_PLAYERS), t: num, last: num, done: maybe(num) })),
      ),
      raider: maybe(num),
      aid: maybe(
        list(
          shape({
            to: whole(1, MOST_PLAYERS),
            ids: list(id),
            x: num,
            z: num,
            step: oneOf(AID),
            seen: num,
            until: num,
          }),
        ),
      ),
      muster: maybe(num),
      fleet: maybe(
        shape({
          step: oneOf(FLEET),
          x: num,
          z: num,
          t: num,
          scout: maybe(id),
          mend: maybe(list(shape({ id, t: num }))),
          seen: maybe(shape({ x: num, z: num, n: num, t: num })),
          foes: maybe(counts),
          met: maybe(num),
        }),
      ),
    }),
  ),
  lv: maybe(oneOf(DIFFICULTY)),
  pop: maybe(num),
  cap: maybe(num),
  alarm: maybe(num),
  called: maybe(id),
  struck: maybe(shape({ x: num, z: num, t: num })),
  plan: maybe(
    shape({
      focus: maybe(oneOf(FOCUS)),
      danger: maybe(list(shape({ x: num, z: num, t: num }))),
      told: maybe((v) => isFields(v) && Object.values(v).every(maybe(num))),
      farm: maybe(num),
    }),
  ),
  exp: maybe(list(id)),
};
const purse = shape({ f: num, w: num, g: num, s: num });
/** Player 0 is nature, who owns nothing and is never counted. */
const nature = shape({ ...PLAYER, res: isFields });
const player = shape({
  ...PLAYER,
  res: purse,
  stat: shape({ kills: num, lost: num, gathered: num, trained: num, converted: num }),
  market: shape({ f: num, w: num, s: num }),
});

/** Everything that stands on the map, for this many tiles and players. */
function thingsOf(N: number, players: number) {
  const at: Check = (v) => num(v) && (v as number) >= -1 && (v as number) <= N + 1;
  const common = { id, owner: whole(0, players), x: at, z: at, hp: num, max: num, r: num };
  const unit = shape({
    ...common,
    k: (v) => v === 'u',
    type: unitId,
    dir: num,
    ord: maybe(order),
    q: list(order),
    inside: id,
    spot: maybe(shape({ x: num, z: num, id })),
    gar: maybe(list(id)),
    carry: maybe(shape({ k: isText, n: num })),
    auto: maybe(num),
    stay: maybe(num),
  });
  const inside = shape({
    tx: whole(0, N - 1),
    tz: whole(0, N - 1),
    w: whole(1, 12),
    d: whole(1, 12),
  });
  const building = shape({
    ...common,
    k: (v) => v === 'b',
    type: oneOf(BUILDINGS),
    rot: maybe(flag),
    done: flag,
    prog: num,
    q: list(job),
    rally: maybe(shape({ x: num, z: num })),
    gar: list(id),
    rep: maybe(unitId),
    due: maybe(num),
  });
  const resource: Check = (v) =>
    Array.isArray(v) &&
    id(v[0]) &&
    oneOf(RESOURCES)(v[1]) &&
    at(v[2]) &&
    at(v[3]) &&
    num(v[4]) &&
    num(v[5]) &&
    maybe(unitId)(v[6]) &&
    maybe(num)(v[7]) &&
    num(v[8]);
  return shape({
    units: list(unit),
    blds: list((b) => building(b) && inside(b)),
    ress: list(resource),
  });
}

/**
 * The page writes much of a battle into its HTML. Apart from the names of players no text in a save needs more than
 * letters, so no other text gets through.
 */
function harmless(v: unknown, depth = 0): boolean {
  if (typeof v === 'string') {
    return /^#?[\w-]{0,40}$/.test(v);
  }
  if (typeof v !== 'object' || v === null) {
    return true;
  }
  return (
    depth < 12 &&
    Object.entries(v).every(
      ([k, x]) =>
        /^\w{1,40}$/.test(k) &&
        !/^(__proto__|constructor|prototype)$/.test(k) &&
        ((k === 'name' && name(x)) || harmless(x, depth + 1)),
    )
  );
}

const WORLD = shape({
  cfg: CONFIG,
  tick: id,
  time: num,
  nid: id,
  rng: maybe(num),
  over: maybe(isFields),
  hold: isFields,
  standoff: maybe(num),
  remap: maybe(list(list(id))),
  projs: maybe(list(shape({ x: num, z: num, t: num, T: num, dmg: isFields }))),
});

/** The battle, ready for World, or what is wrong with it. */
export function readSave(v: unknown): SavedWorld | SaveFault {
  if (!isFields(v)) {
    return 'damaged';
  }
  if (typeof v.v === 'number' && v.v > SAVE_FORMAT) {
    return 'newer';
  }
  try {
    if (!harmless(v) || !WORLD(v)) {
      return 'damaged';
    }
    const { size, players: seats } = (v as unknown as SavedWorld).cfg;
    const { players, hold } = v;
    const fits =
      // "2relics": the player and the reason
      Object.entries(hold as Fields).every(([k, t]) => num(t) && seats[Number(k[0]) - 1]) &&
      Array.isArray(players) &&
      players.length === seats.length + 1 &&
      nature(players[0]) &&
      players.slice(1).every(player) &&
      thingsOf(size, seats.length)(v);
    return fits ? (v as unknown as SavedWorld) : 'damaged';
  } catch (e) {
    if (e instanceof Unknown) {
      return 'newer';
    }
    throw e;
  }
}
