import { expect, test } from 'vitest';
import { FACTIONS, MAPS, readSave, World, type FactionId, type MapId } from '../../src/index.ts';

const MINUTES = 25;
const TICKS_A_SECOND = 20;

/** Computers fight a whole battle. It fails on a crash, a number that is not one, or a battle nobody develops in. */
export function checkBattle(map: MapId): void {
  const k = Object.keys(MAPS).indexOf(map);
  const factions = Object.keys(FACTIONS) as FactionId[];
  test(`computers fight ${MINUTES} minutes on ${map}`, () => {
    const players = [0, 1, 2].slice(0, k % 2 ? 3 : 2).map((i) => ({
      name: `P${i}`,
      faction: factions[(k * 3 + i * 2 + 1) % 8],
      color: '#fff',
      ai: i ? ('hard' as const) : ('normal' as const),
    }));
    const w = new World({ map, size: 96, seed: 1000 + k * 77, players });
    let trained = 0;
    let oldest = 0;
    for (let i = 0; i < MINUTES * 60 * TICKS_A_SECOND && !w.over; i++) {
      w.step();
      for (const e of w.ev) {
        if (e.t === 'trained') {
          trained++;
        }
      }
      w.ev.length = 0;
      for (const u of w.units) {
        if (!Number.isFinite(u.x + u.z + u.hp + u.dir)) {
          throw new Error(`tick ${w.tick}: ${JSON.stringify({ ...u, path: null })}`);
        }
      }
      for (const b of w.blds) {
        if (!Number.isFinite(b.hp + b.prog + b.food)) {
          throw new Error(`tick ${w.tick}: ${JSON.stringify(b)}`);
        }
      }
      oldest = Math.max(oldest, ...w.players.map((p) => p.age));
    }
    for (const p of w.players.slice(1)) {
      expect(Object.values(p.res).every((n) => Number.isFinite(n) && n >= 0)).toBe(true);
    }
    expect(trained).toBeGreaterThan(50);
    expect(oldest).toBeGreaterThanOrEqual(2);
    const save = JSON.parse(JSON.stringify(w.save()));
    expect(readSave(save)).toBe(save);
    const again = new World(save.cfg, save);
    expect(again.units.length).toBe(w.units.filter((u) => !u.dead).length);
    for (let i = 0; i < 200; i++) {
      again.step();
    }
  });
}
