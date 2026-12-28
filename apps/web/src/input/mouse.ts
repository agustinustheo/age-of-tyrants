// Mouse and touch on the battlefield.
import type { Spot } from '@tyrants/sim';
import { wake } from '../audio/wake.ts';
import type { Battle, Game } from '../game/game.ts';
import { giveOrder } from '../game/orders.ts';
import { isLine, place, plan } from '../game/placing.ts';
import { selectAlike, selectBox } from '../game/selecting.ts';
import { hidePanels } from '../hud/watch.ts';
import { $ } from '../page/dom.ts';
import { nextUnder } from '../view/picking.ts';
import { aimAt, allAt, pickAt, wouldBe } from './aim.ts';
import { pan, zoomRange, zoomTo } from './camera.ts';
import type { BoxDrag } from './pointer.ts';
import { listenToWheel } from './wheel.ts';

const field = $<HTMLCanvasElement>('#gl');
/** Fingers on the screen, with the place of each. */
const touches = new Map<number, Spot>();
/** Two fingers: how far apart they began, and the zoom then. */
let pinch: { d: number; z: number } | null = null;
/** Runs while a finger rests, until it means a box. */
let press = 0;

const between = (): number => {
  const [a, b] = [...touches.values()];
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
};
/** The point in the middle of them. */
const middle = (): Spot => {
  const [a, b] = [...touches.values()];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
};

/** The first tile of a wall. */
function startWall(g: Battle, x: number, y: number): void {
  if (g.mode?.t === 'build' && isLine(g.mode.type)) {
    const p = g.v.ground(x, y);
    g.mode.from = [p.x | 0, p.z | 0];
  }
}

function touchDown(g: Battle, e: PointerEvent): void {
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) {
    pinch = { d: between(), z: g.v.zoom };
    g.pointer.drag = null;
    clearTimeout(press);
    return;
  }
  const d: BoxDrag = {
    x0: e.clientX,
    y0: e.clientY,
    x1: e.clientX,
    y1: e.clientY,
    touch: true,
    pan: g.mode?.t !== 'build',
  };
  g.pointer.drag = d;
  if (g.mode?.t === 'build') {
    g.mode.from = null;
    startWall(g, e.clientX, e.clientY);
    return;
  }
  if (g.show) {
    return; // no boxes: there is nobody to give orders to
  }
  press = window.setTimeout(() => {
    if (g.pointer.drag === d && d.pan && !d.moved) {
      d.pan = false;
      d.box = true;
      navigator.vibrate?.(15);
    }
  }, 330);
}

/** An order with the right button. With Alt it sends them into a building. */
function command(g: Battle, x: number, y: number, queue: boolean, into: boolean): void {
  if (into && g.mineUnits().length) {
    g.mode = { t: 'garrison' };
  }
  if (g.mineSel().length) {
    const p = g.v.ground(x, y);
    giveOrder(g, p.x, p.z, aimAt(g, x, y), queue);
  }
}

function down(g: Battle, e: PointerEvent): void {
  const { clientX: x, clientY: y } = e;
  field.setPointerCapture(e.pointerId);
  g.pointer.x = x;
  g.pointer.y = y;
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (e.pointerType === 'touch') {
    touchDown(g, e);
    return;
  }
  if (g.show) {
    g.pointer.drag = { x0: x, y0: y, x1: x, y1: y, pan: true };
    e.preventDefault();
    return;
  }
  const m = g.mode;
  if (e.button === 1) {
    g.pointer.drag = { mid: true, x, y };
    e.preventDefault();
  } else if (e.button === 2) {
    if (m?.t === 'build') {
      g.setMode(null);
    } else {
      command(g, x, y, e.shiftKey, e.altKey);
    }
  } else if (e.button) {
    return;
  } else if (m?.t === 'build') {
    if (isLine(m.type)) {
      startWall(g, x, y);
    } else {
      place(g, plan(g, m, x, y), e.shiftKey);
    }
  } else if (m) {
    const p = g.v.ground(x, y);
    giveOrder(g, p.x, p.z, aimAt(g, x, y), e.shiftKey);
  } else {
    g.pointer.drag = { x0: x, y0: y, x1: x, y1: y, box: true };
  }
}

/** Moves the map with a finger, or zooms with two. True when that was all. */
function touchMove(g: Battle, e: PointerEvent, was: Spot): boolean {
  const [x, y]: Spot = [e.clientX, e.clientY];
  touches.set(e.pointerId, [x, y]);
  if (touches.size === 2 && pinch) {
    pan(g.v, (was[0] - x) / 2, (was[1] - y) / 2);
    const d = between();
    if (pinch.d > 0) {
      zoomTo(g.v, (pinch.z * d) / pinch.d, ...middle(), zoomRange());
    } else if (d > 0) {
      pinch = { d, z: g.v.zoom };
    }
    return true;
  }
  const d = g.pointer.drag;
  if (!d || d.mid || !d.pan) {
    return false;
  }
  if (Math.hypot(x - d.x0, y - d.y0) > 9) {
    d.moved = true;
  }
  if (d.moved) {
    pan(g.v, was[0] - x, was[1] - y);
  }
  return true;
}

function move(g: Game, e: PointerEvent): void {
  const { pointer: p, battle } = g;
  if (e.pointerType === 'mouse') {
    p.edge = true;
    p.inside = e.target === field;
  }
  const { x, y } = p;
  p.x = e.clientX;
  p.y = e.clientY;
  p.at = performance.now();
  const was = touches.get(e.pointerId);
  if (!battle || (was && touchMove(battle, e, was))) {
    return;
  }
  const d = p.drag;
  if (d?.mid) {
    pan(battle.v, d.x - p.x, d.y - p.y);
    d.x = p.x;
    d.y = p.y;
  } else if (d) {
    d.x1 = p.x;
    d.y1 = p.y;
    if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 6) {
      d.moved = true;
    }
    if (d.pan && d.moved) {
      pan(battle.v, x - p.x, y - p.y);
    }
  }
}

function up(g: Game, e: PointerEvent): void {
  clearTimeout(press);
  const { pointer, battle, mode } = g;
  const d = pointer.drag;
  const fingers = touches.size;
  touches.delete(e.pointerId);
  if (fingers === 2) {
    pinch = null;
    pointer.drag = null;
    return;
  }
  if (!battle) {
    return;
  }
  pointer.drag = null;
  if (mode?.t === 'build') {
    if (mode.from || d?.touch) {
      place(battle, plan(battle, mode, e.clientX, e.clientY), e.shiftKey);
    }
  } else if (d && !d.mid) {
    const more = e.shiftKey || e.ctrlKey || e.metaKey;
    if (d.box && d.moved) {
      selectBox(battle, d, more, e.altKey);
    } else if (!d.moved) {
      click(battle, e, d, more);
    }
  }
}

function click(g: Battle, e: PointerEvent, d: BoxDrag, more: boolean): void {
  const { clientX: x, clientY: y } = e;
  const { pointer } = g;
  const t = pickAt(g, x, y);
  if (g.show) {
    if (g.show.clean) {
      hidePanels(g, false); // the way back for a finger
    } else {
      g.select(t ? [t] : []);
    }
    return;
  }
  const now = performance.now();
  if (d.touch) {
    // a tap on your own people chooses them, any other tap is an order for those you have
    const own = t && t.owner === g.me && t.k !== 'r';
    if (g.mode || (g.mineUnits().length && !(own && wouldBe(g, t) === 'move'))) {
      const p = g.v.ground(x, y);
      giveOrder(g, p.x, p.z, g.mode ? aimAt(g, x, y) : t, false);
      return;
    }
  }
  const { last } = pointer;
  const here = !!last && Math.hypot(x - last.x, y - last.y) < 14;
  const all = here ? allAt(g, x, y) : [];
  /** What the last click took, or the first thing here. */
  const same = (g.sel.size === 1 && all.find((e) => g.sel.has(e.id))) || t;
  if (same && here && last.type === same.type && now - last.t < 400 && same.owner === g.me) {
    selectAlike(g, same, more);
    last.t = now;
    return;
  }
  const chosen = here && !more ? nextUnder(all, g.sel) : t;
  pointer.last = chosen && { type: chosen.type, t: now, x, y };
  const [first] = g.mineSel();
  if (t && more && t.owner === g.me && first?.k === t.k) {
    if (g.sel.has(t.id)) {
      g.sel.delete(t.id);
    } else {
      g.sel.add(t.id);
    }
    g.ui.refresh(true);
  } else {
    g.select(chosen ? [chosen] : []);
  }
}

export function listenToPointer(g: Game): void {
  field.addEventListener('contextmenu', (e) => e.preventDefault());
  field.addEventListener('pointerdown', (e) => {
    wake();
    if (g.battle) {
      down(g.battle, e);
    }
  });
  addEventListener('pointermove', (e) => move(g, e));
  addEventListener('pointerup', (e) => up(g, e));
  addEventListener('pointercancel', (e) => {
    clearTimeout(press);
    touches.delete(e.pointerId);
    g.pointer.drag = null;
    pinch = null;
  });
  document.addEventListener('pointerleave', () => {
    g.pointer.edge = false;
  });
  listenToWheel(g, field);
}
