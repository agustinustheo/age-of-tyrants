// What the pointer means on the battlefield, and the cursor that shows it.
import type { Answer, Entity } from '@tyrants/sim';
import { UNITS } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { cursor } from '../page/glyphs.ts';
import { NEAR_MISS } from '../view/picking.ts';

const field = $<HTMLCanvasElement>('#gl');

/** Milliseconds after which a resting cursor leaves a clean picture. */
const REST = 1200;

/** Everything at this spot, what a click takes first at the front. */
export const allAt = (g: Battle, x: number, y: number): Entity[] => g.v.under(x, y, NEAR_MISS);
export const pickAt = (g: Battle, x: number, y: number): Entity | null => allAt(g, x, y)[0] ?? null;

/** What an order at this spot would be. */
export const wouldBe = (g: Battle, t: Entity): Answer => {
  const us = g.mineUnits().map((u) => u.id);
  return us.length
    ? g.w.exec(g.me, ['smart', us, t.x, t.z, t.id, g.form, false, g.mode?.t === 'garrison'], true)
    : 'move';
};

/**
 * What an order at this spot is about. One of your own people must not shield an enemy tower, and a wall not the
 * building site behind it: when the first thing is your own and there is nothing to do with it, the next one counts.
 */
export function aimAt(g: Battle, x: number, y: number): Entity | null {
  const all = allAt(g, x, y);
  const [t] = all;
  if (!t || t.k === 'r' || g.w.foe(g.me, t.owner) || wouldBe(g, t) !== 'move') {
    return t ?? null;
  }
  if (t.k === 'u') {
    return all.find((e) => e.k !== 'u' || g.w.foe(g.me, e.owner)) ?? null;
  }
  return all.find((e) => e.k === 'b' && e.owner === g.me && !e.done) ?? t;
}

const CURSOR = {
  amove: cursor('attack', '#ff6a55'),
  gather: cursor('axe', '#fff'),
  build: cursor('repair', '#fff'),
  garrison: cursor('garrison', '#8fd0ff'),
  patrol: cursor('patrol', '#fff'),
};

/** What the selected units would do to t. */
function cursorFor(g: Battle, t: Entity): string | null {
  const us = g.mineUnits();
  if (!us.length) {
    return null;
  }
  const worker = us.some((e) => e.type === 'villager');
  if (t.k === 'r') {
    // villagers fish near the shore, boats anywhere
    return (t.type === 'fish' ? wouldBe(g, t) === 'gather' : worker && t.type !== 'relic')
      ? CURSOR.gather
      : null;
  }
  if (t.owner && g.w.foe(g.me, t.owner)) {
    return CURSOR.amove;
  }
  if (!t.owner) {
    return worker && t.k === 'u' && UNITS[t.type].food ? CURSOR.gather : CURSOR.amove;
  }
  if (t.k === 'b' && worker) {
    return !t.done || t.hp < t.max ? CURSOR.build : t.type === 'farm' ? CURSOR.gather : null;
  }
  return null;
}

export function updateCursor(g: Battle): void {
  let c = 'default';
  const { pointer: p, mode } = g;
  if (g.show?.clean && performance.now() - p.at > REST) {
    c = 'none'; // a clean picture has no cursor either
  } else if (g.show && p.drag) {
    c = 'grabbing';
  } else if (p.inside && !p.drag) {
    const t = (g.sel.size && !g.show ? aimAt : pickAt)(g, p.x, p.y);
    g.hover = mode?.t === 'build' ? null : t; // a building to be placed needs no other mark beside it
    if (mode?.t === 'build') {
      c = 'none';
    } else if (mode) {
      c = CURSOR[mode.t];
    } else if (t) {
      c = cursorFor(g, t) ?? c;
    }
  } else {
    g.hover = null;
  }
  if (field.style.cursor !== c) {
    field.style.cursor = c;
  }
}
