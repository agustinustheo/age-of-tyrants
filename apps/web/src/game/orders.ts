// The orders of the player: what a click means for the units that are selected.
import type { Speed } from '@tyrants/net';
import { SPEEDS } from '@tyrants/net';
import type { Building, Entity, Unit, UnitId } from '@tyrants/sim';
import { AGES, BUILDINGS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle, Game } from './game.ts';
import { voice } from './voice.ts';

const RED = '#ff5a43';
const GREEN = '#7dff8e';
const YELLOW = '#ffe27a';

export function giveOrder(g: Battle, x: number, z: number, t: Entity | null, queue: boolean): void {
  const es = g.mineSel();
  const us = g.mineUnits();
  const ids = us.map((u) => u.id);
  const target = t?.id ?? null;
  if (!es.length) {
    g.mode = null;
    return;
  }
  const m = g.mode?.t;
  if (!us.length) {
    g.cmd(['rally', es.map((b) => b.id), x, z, target]);
    g.mark(x, z, YELLOW);
    play('order');
    return;
  }
  if (m === 'amove' || m === 'patrol') {
    if (t && t.owner && g.w.foe(g.me, t.owner) && m === 'amove') {
      g.cmd(['smart', ids, x, z, t.id, g.form, queue]);
    } else {
      g.cmd(['move', ids, x, z, m, g.form, queue]);
    }
    g.mark(x, z, RED);
    play('order');
    if (!queue) {
      g.setMode(null);
    }
    return;
  }
  const k = g.cmd(['smart', ids, x, z, target, g.form, queue, m === 'garrison']);
  if (m === 'garrison' && k !== 'garrison') {
    g.say('Choose a town center, tower, castle or transport.');
  }
  if (m) {
    g.setMode(null);
  }
  if (k === 'refused') {
    return; // the news says why
  }
  const at = t && k !== 'move' ? t : { x, z };
  g.mark(at.x, at.z, k === 'attack' || k === 'convert' ? RED : k === 'move' ? GREEN : YELLOW);
  play('order');
  if (Math.random() < 0.5) {
    voice(g, us[0]);
  }
}

/** Lines up again in the formation that was just chosen, unless they are on their way somewhere. */
export function reform(g: Battle, us: readonly Unit[]): void {
  const moving = us.filter((u) => u.ord && (u.ord.t === 'move' || u.ord.t === 'amove'));
  if (moving.length > 1) {
    return;
  }
  const list = us.filter((u) => u.type !== 'villager');
  if (list.length < 2) {
    return;
  }
  let x = 0;
  let z = 0;
  for (const u of list) {
    x += u.x;
    z += u.z;
  }
  const ids = list.map((u) => u.id);
  g.cmd(['move', ids, x / list.length, z / list.length, 'move', g.form]);
}

export function unload(g: Battle, u: Unit): void {
  const r = g.cmd(['eject', u.id]);
  if (typeof r === 'string') {
    g.say(r, 'no');
  } else {
    play('splash');
  }
}

/** Removes the first of the selection, or all of it. */
export function destroy(g: Battle, all: boolean): void {
  const own = g.mineSel();
  const es = all ? own : own.slice(0, 1);
  if (!es.length) {
    return;
  }
  const now = performance.now();
  const b = es.find((e) => e.k === 'b' && e.done && !BUILDINGS[e.type].wall); // a finished building takes a second press
  if (b?.k === 'b' && !(g.sure?.id === b.id && now - g.sure.t < 3500)) {
    g.sure = { id: b.id, t: now };
    g.say(`Demolish the ${BUILDINGS[b.type].name}? Press again to confirm.`, 'no');
    return;
  }
  g.sure = null;
  g.cmd(['destroy', es.map((e) => e.id)]);
  for (const e of es) {
    g.sel.delete(e.id);
  }
  g.ui.refresh(true);
}

/** These buildings go on training this unit whenever they can, or stop. */
export function keepTraining(g: Battle, bs: readonly Building[], type: UnitId, on: boolean): void {
  const why = g.cmd(['repeat', bs.map((b) => b.id), type, on]);
  if (typeof why === 'string') {
    g.say(why, 'no');
    return;
  }
  play(on ? 'order' : 'click');
  const { name } = g.w.players[g.me].us[type];
  g.ui.log(on ? `Repeat training: ${name}.` : `Repeat training stops: ${name}.`);
}

/** Repeat training leaves the price of the next age alone, or no longer. */
export function saveForAge(g: Battle, on: boolean): void {
  const why = g.cmd(['save', on]);
  if (typeof why === 'string') {
    g.say(why, 'no');
    return;
  }
  play('click');
  const age = AGES[g.w.players[g.me].age + 1];
  g.ui.log(
    on
      ? `Saving for the ${age}. Repeat training leaves its price alone.`
      : `No longer saving for the ${age}.`,
  );
}

export function ringBell(g: Battle): void {
  const on = g.cmd(['bell']);
  play('bell');
  g.ui.log(
    on ? 'The bell rings. Villagers run for shelter.' : 'All clear. Villagers return to work.',
  );
}

/** One step faster or slower. */
export function changePace(g: Battle, d: 1 | -1): void {
  const i = Math.max(0, Math.min(3, SPEEDS.indexOf(g.speed as Speed) + d));
  if (g.net && !g.net.host) {
    g.say('Only the host can change the speed.');
    return;
  }
  setPace(g, SPEEDS[i]);
  if (!g.net) {
    g.ui.log(`Game speed ${g.speed}×`);
  }
}

/** In a match the host's choice goes to everyone. */
export function setPace(g: Game, speed: Speed): void {
  if (g.net) {
    g.net.order(['speed', speed]);
  } else if (g.w) {
    g.speed = g.w.cfg.speed = speed;
  }
}
