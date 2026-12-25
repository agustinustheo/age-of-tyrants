// The flat canvas over the battlefield: health bars, group numbers, ranges and the selection box.
import { BUILDINGS } from '@tyrants/sim';
import { $, context, readable } from '../page/dom.ts';
import type { Reach } from '../view/marks.ts';
import type { Shown } from '../view/picking.ts';
import { PPU } from '../view/projection.ts';
import type { Battle } from './game.ts';
import { boxOf } from './selecting.ts';

const canvas = $<HTMLCanvasElement>('#over');
const x = context(canvas);

export function clearOverlay(): void {
  x.clearRect(0, 0, canvas.width, canvas.height);
}

export function sizeOverlay(): void {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}

export function drawOverlay(g: Battle): void {
  clearOverlay();
  if (g.show?.clean) {
    return;
  }
  for (const q of g.v.shown) {
    healthBar(g, q);
  }
  groupNumbers(g);
  if (g.v.reach) {
    range(g, g.v.reach);
  }
  const d = g.pointer.drag;
  if (d?.box && d.moved) {
    const [a, b, c, e] = boxOf(d);
    x.strokeStyle = '#000';
    x.strokeRect(a + 1.5, b + 1.5, c - a, e - b);
    x.strokeStyle = '#fff';
    x.strokeRect(a + 0.5, b + 0.5, c - a, e - b);
  }
}

function healthBar(g: Battle, q: Shown): void {
  const { e } = q;
  const { v, w } = g;
  if (e.k === 'r') {
    return;
  }
  const chosen = g.sel.has(e.id) || g.hover === e;
  const fresh = e.hp < e.max && w.tick - (e.lastHit ?? -999) < 80;
  if (
    (!chosen && !fresh) ||
    (e.k === 'b' && (e.type === 'farm' || (BUILDINGS[e.type].wall && !chosen)))
  ) {
    return;
  }
  const [a, b] = v.screen(q.x, q.y + q.h + (e.k === 'b' ? 0.5 : 0.22), q.z);
  // far out bars get shorter, so that those of an army do not cover it, and up close they grow
  const k = Math.max(0.55, Math.min(1.6, Math.sqrt(v.zoom)));
  const W = Math.round(k * (e.k === 'b' ? 26 + q.r * 22 : Math.max(24, q.r * 50)));
  const f = Math.max(0, e.hp / e.max);
  const X = Math.round(a - W / 2);
  const Y = Math.round(b);
  x.fillStyle = '#000';
  x.fillRect(X - 1, Y - 1, W + 2, 6);
  x.fillStyle = '#6b120a';
  x.fillRect(X, Y, W, 4);
  x.fillStyle =
    g.show && e.owner
      ? readable(w.players[e.owner].color)
      : e.owner === g.me
        ? '#43d648'
        : w.foe(g.me, e.owner) && e.owner
          ? '#ff5e48'
          : '#f0cf4c';
  x.fillRect(X, Y, Math.ceil(W * f), 4);
  if (e.k === 'b' && !e.done) {
    x.fillStyle = '#e8e2d2';
    x.fillRect(X, Y + 5, Math.ceil(W * e.prog), 2);
  }
}

function groupNumbers(g: Battle): void {
  x.font = '600 14px Grenze, Georgia, serif';
  for (const [n, ids] of Object.entries(g.groups)) {
    for (const i of ids) {
      const e = g.sel.has(i) ? g.w.getUnit(i) : undefined;
      if (!e || e.inside) {
        continue;
      }
      const [a, b] = g.v.screen(e.x, g.v.unitY(e, e.x, e.z), e.z);
      x.fillStyle = '#000';
      x.fillText(n, a - 19, b + 1);
      x.fillStyle = '#fff';
      x.fillText(n, a - 20, b);
    }
  }
}

function range(g: Battle, [a, b, c, r]: Reach): void {
  const [X, Y] = g.v.screen(a, b, c);
  const k = r * PPU * g.v.zoom;
  x.setLineDash([9, 7]);
  for (const [color, width] of [
    ['#000a', 4],
    ['#ffe9ae', 1.5],
  ] as const) {
    x.strokeStyle = color;
    x.lineWidth = width;
    x.beginPath();
    x.ellipse(X, Y, k, k / 2, 0, 0, 7);
    x.stroke();
  }
  x.setLineDash([]);
  x.lineWidth = 1;
}
