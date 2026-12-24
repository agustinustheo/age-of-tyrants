// Choosing units and buildings.
import type { Building, BuildingId, Category, Entity, Unit } from '@tyrants/sim';
import { BUILDINGS, UNITS } from '@tyrants/sim';
import type { BoxDrag } from '../input/pointer.ts';
import { $ } from '../page/dom.ts';
import type { Shown } from '../view/picking.ts';
import type { Battle } from './game.ts';
import { voice } from './voice.ts';

/** Most units one selection holds. */
export const MOST = 80;

/** What nobody would call an army. */
const isWorker = (u: Unit): boolean => UNITS[u.type].cat === 'villager' || u.type === 'fishingShip';
const catOf = (u: Unit): Category => UNITS[u.type].cat;
const mine = (g: Battle): Unit[] => g.w.units.filter((u) => u.owner === g.me && !u.inside);

export function select(g: Battle, es: readonly Entity[], add: boolean): void {
  if (!add) {
    g.sel.clear();
  }
  for (const e of es) {
    g.sel.add(e.id);
  }
  if (!add || !g.mineSel().some((u) => u.type === 'villager')) {
    g.ui.page = null;
  }
  g.mode = null;
  g.ui.refresh(true);
  if (es[0]) {
    voice(g, es[0], true);
  }
}

/** The next villager, or soldier, with nothing to do. Or all of them. */
export function selectIdle(g: Battle, soldiers = false, all = false): void {
  const L = mine(g).filter(
    (u) =>
      !u.ord &&
      (soldiers
        ? !isWorker(u) && catOf(u) !== 'animal'
        : u.type === 'villager' || u.type === 'fishingShip'),
  );
  if (!L.length) {
    return;
  }
  if (all) {
    g.select(L.slice(0, MOST));
    return;
  }
  const [c] = g.sel;
  const next = L[(L.findIndex((u) => u.id === c) + 1) % L.length];
  g.select([next]);
  g.v.center(next.x, next.z);
}

export function selectArmy(g: Battle): void {
  g.select(mine(g).filter((u) => !isWorker(u) && catOf(u) !== 'animal'));
}

const finished = (g: Battle, types: readonly BuildingId[]): Building[] =>
  g.w.blds.filter((b) => b.owner === g.me && types.includes(b.type) && b.done);
const none = (g: Battle, type: BuildingId): void =>
  g.say(`You have no ${BUILDINGS[type].name}.`, 'no');

/** All buildings of these kinds. */
export function selectEvery(g: Battle, types: readonly BuildingId[]): void {
  const L = finished(g, types);
  if (L.length) {
    g.select(L);
  } else {
    none(g, types[0]);
  }
}

/** Goes to the next building of this kind. */
export function cycle(g: Battle, type: BuildingId): void {
  const L = finished(g, [type]);
  if (!L.length) {
    none(g, type);
    return;
  }
  const next = L[(L.findIndex((b) => g.sel.has(b.id)) + 1) % L.length];
  g.select([next]);
  g.v.center(next.x, next.z);
}

/** Left, top, right and bottom of a box that was dragged in any direction. */
export const boxOf = (d: BoxDrag): [left: number, top: number, right: number, bottom: number] => [
  Math.min(d.x0, d.x1),
  Math.min(d.y0, d.y1),
  Math.max(d.x0, d.x1),
  Math.max(d.y0, d.y1),
];

/**
 * Everyone whose body touches the box, also those hidden behind a building. Villagers and soldiers come together;
 * `war` leaves the villagers out.
 */
export function selectBox(g: Battle, d: BoxDrag, add: boolean, war: boolean): void {
  const [left, top, right, bottom] = boxOf(d);
  const { v } = g;
  const L: Unit[] = [];
  for (const q of v.shown) {
    if (q.e.k === 'u' && q.e.owner === g.me) {
      const [x, y] = v.screen(q.x, q.y, q.z);
      const head = v.screen(q.x, q.y + q.h, q.z)[1];
      const r = Math.max(7, q.r * 50 * v.zoom);
      if (x + r > left && x - r < right && y > top && head < bottom) {
        L.push(q.e);
      }
    }
  }
  const men = L.filter((u) => catOf(u) !== 'animal');
  const army = war ? men.filter((u) => !isWorker(u)) : men;
  const out = army.length ? army : men.length ? men : L;
  if (out.length) {
    g.select(out.slice(0, MOST), add);
  } else if (!add) {
    g.select([]);
  }
}

/** All of one kind on the screen, not counting what the panels cover. */
export function selectAlike(g: Battle, t: Entity, add: boolean): void {
  const { v } = g;
  const visible = (q: Shown) => {
    const [x, y] = v.screen(q.x, q.y + q.h * 0.4, q.z);
    return (
      x > 0 &&
      x < innerWidth &&
      y > $('#top').offsetHeight &&
      y < innerHeight - $('#bar').offsetHeight
    );
  };
  g.select(
    v.shown
      .filter((q) => q.e.type === t.type && q.e.owner === g.me && q.e.k === t.k && visible(q))
      .map((q) => q.e),
    add,
  );
}
