// A battle with nothing in it but open ground, for tests that put their own units there.
import type { FormationId, Unit, UnitId } from '../../src/index.ts';
import { World } from '../../src/index.ts';

/** The middle of the open ground. There is nothing in the way for 26 tiles to every side. */
export const X = 44.5;
export const Z = 40.5;

export function openField(): World {
  const w = new World({
    map: 'plains',
    size: 88,
    seed: 5,
    start: 'tyrant',
    players: (['iron', 'sky'] as const).map((f) => ({
      name: f,
      faction: f,
      color: '#fff',
      ai: null,
    })),
  });
  w.units.length = 0;
  for (const b of [...w.blds]) {
    if (Math.hypot(b.x - X, b.z - Z) < 26) {
      throw new Error('a town is in the way');
    }
  }
  for (const r of [...w.ress]) {
    if (Math.hypot(r.x - X, r.z - Z) < 26) {
      w.removeRes(r);
    }
  }
  for (const p of [1, 2]) {
    w.players[p].vis.fill(1);
    w.players[p].exp.fill(1);
  }
  w.nav.regions();
  return w;
}

/** A crowd, shoulder to shoulder. */
export function crowd(w: World, type: UnitId, n: number, x: number, z: number, owner = 1): Unit[] {
  const c = Math.ceil(Math.sqrt(n));
  const d = w.players[owner].us[type].r * 2 + 0.1;
  return Array.from({ length: n }, (_, i) =>
    w.addUnit(type, owner, x + ((i % c) - c / 2) * d, z + (Math.floor(i / c) - c / 2) * d),
  );
}

export const idsOf = (us: readonly Unit[]): number[] => us.map((u) => u.id);

export const send = (w: World, us: readonly Unit[], x: number, z: number, form: FormationId) =>
  w.exec(us[0].owner, ['move', idsOf(us), x, z, 'move', form]);

export function run(w: World, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds * 20; i++) {
    w.step();
    w.ev.length = 0;
    each?.();
  }
}

/** Nobody can die: a test counts who is hit. */
export function toughen(us: readonly Unit[]): void {
  for (const u of us) {
    u.hp = u.max = 1e6;
  }
}

/** Pairs that stand inside each other. */
export function overlaps(us: readonly Unit[]): number {
  let n = 0;
  for (const u of us) {
    for (const v of us) {
      if (u.id < v.id && Math.hypot(u.x - v.x, u.z - v.z) < (u.r + v.r) * 0.8) {
        n++;
      }
    }
  }
  return n;
}

/** The furthest anybody moves in some seconds. */
export function restless(w: World, us: readonly Unit[], seconds: number): number {
  const at = us.map((u) => [u.x, u.z]);
  let far = 0;
  run(w, seconds, () => {
    us.forEach((u, i) => {
      far = Math.max(far, Math.hypot(u.x - at[i][0], u.z - at[i][1]));
    });
  });
  return far;
}
