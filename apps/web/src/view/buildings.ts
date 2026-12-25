// Buildings, their fires and smoke, and their ruins.
import type { Building, FactionId, World } from '@tyrants/sim';
import { BUILDINGS, FACTIONS } from '@tyrants/sim';
import { heightOf, HIDDEN, HIDDEN_WALL, LOST } from './hidden.ts';
import { rgbOf } from './projection.ts';
import { BF } from './sprites/frames.ts';
import type { View } from './view.ts';

export function drawRuins(v: View, dt: number): void {
  v.ruins = v.ruins.filter((b) => (b.t += dt) < 14);
  for (const b of v.ruins) {
    if (v.inView(b.x, b.z, 5)) {
      v.building(b.type, b.st, b.rot).add(
        b.x,
        b.y,
        b.z,
        BF.rubble,
        [0.35, 0.3, 0.27],
        -b.w / 2,
        Math.min(1, (14 - b.t) / 4),
      );
    }
  }
}

/** The picture of a building at work, or of how far it is built. */
function stage(b: Building, t: number): number {
  if (b.done) {
    return b.type === 'mill' ? BF.spin + (((t * 5 + b.id) | 0) % 8) : BF.full;
  }
  return b.prog < 0.25 ? BF.s1 : b.prog < 0.6 ? BF.s2 : BF.s3;
}

/** Fire on a damaged building, the forge's smoke, and the lights of the Pale Covenant. */
function smoulder(v: View, b: Building, style: FactionId, y: number, dt: number): void {
  const d = BUILDINGS[b.type];
  if (!d.walk && b.hp < b.max * 0.7) {
    const f = 1 - b.hp / b.max;
    if (Math.random() < dt * 16 * f) {
      const X = b.x + (Math.random() - 0.3) * b.w * 0.6;
      const Z = b.z + (Math.random() - 0.3) * b.d * 0.6;
      const Y = y + d.h * (0.25 + Math.random() * 0.4);
      v.fx.puff(X, Y, Z, 'fire');
      if (Math.random() < 0.6) {
        v.fx.puff(X, Y + 0.3, Z, 'smoke');
      }
    }
  } else if (b.type === 'blacksmith' && Math.random() < dt * 3) {
    v.fx.puff(b.x - 0.6, y + 1.7, b.z - 0.55, 'smoke');
  } else if (
    style === 'pale' &&
    ['castle', 'shrine', 'tc'].includes(b.type) &&
    Math.random() < dt * 4
  ) {
    v.fx.puff(b.x + (Math.random() - 0.5) * b.w, y + 0.3, b.z + b.d * 0.5, 'ghost');
  }
}

export function drawBuildings(
  v: View,
  w: World,
  sel: ReadonlySet<number>,
  t: number,
  dt: number,
): void {
  const { me } = v;
  for (const b of w.blds) {
    if (!v.inView(b.x, b.z, 5 + b.w)) {
      continue;
    }
    const seen = v.reveal || w.sees(me, b);
    if (!seen && !((b.known ?? 0) & (1 << me))) {
      continue;
    }
    const d = BUILDINGS[b.type];
    const p = w.players[b.owner];
    const st = FACTIONS[p.faction].style;
    const y = d.water ? 0 : w.height(b.x, b.z);
    const hurt = w.tick - (b.lastHit ?? -99) < 3 ? 0.3 : 0;
    const fr = stage(b, t);
    const S = v.building(b.type, st, b.rot);
    const color = rgbOf(p.color);
    const bias = (b.id % 32) * 0.001;
    const slope = b.w > b.d ? 1 : b.d > b.w ? -1 : 0;
    S.add(b.x, y, b.z, fr, color, bias, 1, hurt, slope);
    const h = heightOf(b);
    const body = { id: b.id, x: b.x, z: b.z, r: b.w / 2, d: b.d / 2, h };
    const lost = !d.walk && v.hidden.has(w, body, t, d.wall && !d.gate ? HIDDEN_WALL : HIDDEN);
    // where a site is, and what nobody would find, always shows through. Another one does when it is
    // selected, but not one piece of a long wall: its own neighbours stand before it
    const first = !d.walk && (!b.done || lost);
    if (first || (!d.walk && (!d.wall || d.gate) && sel.has(b.id))) {
      S.as('seen').add(b.x, y, b.z, fr, color, bias, b.done && !sel.has(b.id) ? LOST : 1, 0, slope);
    }
    if (v.hover === b.id) {
      S.as('rim').add(b.x, y, b.z, fr, color);
    }
    v.shown.push({
      e: b,
      s: v.outlineOf(b.type, st, b.rot),
      f: fr,
      k: d.walk ? 1.2 : first ? 0.8 : 1,
      x: b.x,
      y,
      z: b.z,
      r: b.w / 2,
      d: b.d / 2,
      h: b.done ? d.h * 0.85 : 0.6,
    });
    if (sel.has(b.id)) {
      v.outline.add(
        b.x,
        y,
        b.z,
        b.w + 0.1,
        b.owner === me ? '#ffffff' : w.foe(me, b.owner) ? '#ff5a43' : '#ffe27a',
        b.d + 0.1,
      );
    }

    if (b.done && seen) {
      smoulder(v, b, st, y, dt);
    }
  }
}
