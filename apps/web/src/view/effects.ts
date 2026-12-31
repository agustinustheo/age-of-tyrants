// What an event of the simulation looks like: dust, sparks, smoke, a fallen unit, a shaking screen.
import type { EventOf, GameEvent, RuinEvent, World } from '@tyrants/sim';
import { BUILDINGS, FACTIONS, UNITS, WATER_Y } from '@tyrants/sim';
import type { Puff } from './particles.ts';
import { rgbOf } from './projection.ts';
import { treeOf } from './scenery.ts';
import { facing } from './units.ts';
import type { View } from './view.ts';
import { lookOf } from './stages.ts';
import { modelFor } from './women.ts';

const shake = (v: View, by: number, most = 0.5): void => {
  v.shake = Math.min(most, v.shake + by);
};

export function showEvent(v: View, w: World, e: GameEvent): void {
  if (e.t === 'gone') {
    const r = e.e;
    if (r.type === 'tree' && v.seesSpot(r.x, r.z)) {
      const [k, n] = treeOf(v, r.v);
      v.fellers.push({ k, n, x: r.x, z: r.z, t: 0 });
    }
    return;
  }
  if (!('x' in e) || !v.seesSpot(e.x, e.z)) {
    return;
  }
  if (!v.inView(e.x, e.z, 5)) {
    if (v.everywhere && e.t === 'die') {
      layDown(v, w, e);
    } else if (v.everywhere && e.t === 'ruin') {
      leaveRuin(v, w, e);
    }
    return;
  }
  const { x, z } = e;
  const y = Math.max(WATER_Y, w.height(x, z));
  const R = Math.random;
  const many = (n: number, k: Puff, s = 1, h = 0.3, size = 1) => {
    for (let i = 0; i < n; i++) {
      v.fx.puff(x + (R() - 0.5) * s, y + h * (0.4 + R()), z + (R() - 0.5) * s, k, size);
    }
  };
  switch (e.t) {
    case 'die': {
      const d = UNITS[e.type];
      if (d.food) {
        break; // it leaves a carcass
      }
      layDown(v, w, e);
      many(3 + d.r * 7, d.domain === 'water' ? 'foam' : 'dust', d.r, 0.2);
      if (d.r > 0.9) {
        shake(v, 0.3);
      }
      break;
    }
    case 'boom':
      if (e.kind === 'rock') {
        many(9, 'dust', e.r, 0.3);
      } else {
        many(10, 'smoke', e.r, 0.4, 1.2);
        many(6, 'blast', e.r, 0.3, 1.2);
        shake(v, 0.15);
      }
      many(8, 'chip', 0.3, 0.3);
      break;
    case 'shot':
      if (e.kind === 'cannon') {
        many(7, 'smoke', 0.3, 1.6);
        many(1, 'blast', 0.1, 1.5);
      }
      break;
    case 'clash':
      many(e.big ? 5 : 2, e.b ? 'chip' : 'spark', 0.2, 0.6);
      break;
    case 'work':
      if (e.k === 'tree' || e.k === 'gold' || e.k === 'stone' || e.k === 'build') {
        many(1, e.k === 'gold' ? 'spark' : 'chip', 0.3, 0.4);
      }
      break;
    case 'ruin':
      showRuin(v, w, e, many);
      break;
    case 'heal':
      many(1, 'heal', 0.2, 0.8);
      break;
    case 'chant':
      many(3, 'amber', 0.6, 0.4);
      break;
    case 'converted':
    case 'relic':
      many(16, 'amber', 0.8, 0.4);
      break;
    case 'raise':
      many(12, 'ghost', 0.5, 0.2);
      break;
    case 'built':
      many(10, 'dust', 2, 0.3);
      break;
  }
}

function showRuin(
  v: View,
  w: World,
  e: RuinEvent,
  many: (n: number, k: Puff, s?: number, h?: number, size?: number) => void,
): void {
  many(e.done ? 12 * e.w : 5, 'dust', e.w, 1, 1.6);
  if (e.done) {
    many(5 * e.w, 'smoke', e.w, 1, 1.4);
  }
  if (e.w > 1) {
    shake(v, 0.12 * e.w, 0.6);
  }
  leaveRuin(v, w, e);
}

function layDown(v: View, w: World, { type, x, z, dir, owner, id }: EventOf<'die'>): void {
  if (!UNITS[type].food) {
    const p = w.players[owner];
    const look = modelFor(lookOf(p, type), id);
    v.corpses.push({ type, look, x, z, k: facing(dir), t: 0, c: rgbOf(p.color) });
  }
}

function leaveRuin(v: View, w: World, e: RuinEvent): void {
  const d = BUILDINGS[e.type];
  if (e.done && !d.walk) {
    v.ruins.push({
      type: e.type,
      st: FACTIONS[w.players[e.owner].faction].style,
      rot: e.w !== d.w ? 1 : 0,
      x: e.x,
      y: d.water ? 0 : w.height(e.x, e.z),
      z: e.z,
      w: e.w,
      t: 0,
    });
  }
}
