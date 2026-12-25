// Where a player is attacked right now, worked out from who was hit lately and who stands near them.
import { BUILDINGS } from './data/buildings.ts';
import { UNITS } from './data/units.ts';
import { hypot } from './exact.ts';
import { DT } from './time.ts';
import type { Building, Fighter, Player, Point } from './types.ts';
import type { World } from './world.ts';

/** Seconds after a hit in which someone counts as attacked. */
const FRESH = 10;
/** Tiles from which an enemy can have struck: a little more than the longest shot. */
const STRIKE = 14;
/** Tiles around a building that are its owner's land, whatever else stands there. */
const YARD = 12;

/** An attack on a player: the middle of it, and the enemies around it. */
export interface Raid extends Point {
  foes: Fighter[];
}

/** Only for those who may call one day: nobody else needs it, and their battles are saved as they always were. */
export function rememberBlow(world: World, p: Player, at: Point): void {
  if (world.players.some((q) => q.id && q !== p && q.team === p.team)) {
    p.struck = { x: at.x, z: at.z, t: world.tick };
  }
}

/** Fighters and buildings that shoot. Villagers do not count. */
function dangerous(e: Fighter): boolean {
  if (e.k === 'b') {
    return e.done && !!BUILDINGS[e.type].arrows;
  }
  const d = UNITS[e.type];
  return !e.dead && !e.inside && !!d.atk && d.cat !== 'villager' && d.cat !== 'animal';
}

/**
 * Where enemy players attack this one now, or null. Of several places it is the one with the most enemies. Whoever is
 * struck in front of an enemy town went there themselves, and that is no attack on them. Nor are wild animals.
 */
export function raidOn(world: World, p: Player): Raid | null {
  const struck: Point[] = [...world.blds, ...world.units].filter(
    (e) =>
      e.owner === p.id &&
      !e.dead &&
      !(e.k === 'u' && e.inside) &&
      e.lastHit !== undefined &&
      world.tick - e.lastHit < FRESH / DT,
  );
  // whoever was struck last may be dead by now
  const last = p.ai ? p.ai.threat : p.struck;
  if (last && world.tick - last.t < FRESH / DT) {
    struck.push(last);
  }
  if (!struck.length) {
    return null;
  }
  const foes = [...world.units, ...world.blds].filter(
    (e) => e.owner && world.foe(e.owner, p.id) && dangerous(e),
  );
  let raid: Raid | null = null;
  let most = 0;
  for (const e of struck) {
    const near = foes.filter((f) => hypot(f.x - e.x, f.z - e.z) < STRIKE);
    if (near.length > most && atHome(world, p, e)) {
      most = near.length;
      raid = { x: e.x, z: e.z, foes: near };
    }
  }
  return raid;
}

/** On the land of this player or an ally, and not in front of an enemy town. */
function atHome(world: World, p: Player, at: Point): boolean {
  let own = 1e9;
  let theirs = 1e9;
  const far = (b: Building) => hypot(b.x - at.x, b.z - at.z);
  for (const b of world.blds) {
    if (!world.foe(b.owner, p.id)) {
      own = Math.min(own, far(b));
    } else if (!BUILDINGS[b.type].wall) {
      theirs = Math.min(theirs, far(b));
    }
  }
  return own < YARD || own <= theirs;
}
