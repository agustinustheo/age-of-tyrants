// Moving the map and zooming.
import type { Battle } from '../game/game.ts';
import { PPU } from '../view/projection.ts';
import type { View } from '../view/view.ts';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const S = Math.SQRT1_2;
/** Pixels a second, and tiles along a side from which it goes faster, so that no map takes longer to cross. */
const SCROLL = 900;
const WIDE = 187;

/** The step nearest to the zoom: a director's camera may be on its way between two. */
export const zoomStep = (v: View): number =>
  ZOOMS.reduce(
    (best, z, i) => (Math.abs(z - v.zoom) < Math.abs(ZOOMS[best] - v.zoom) ? i : best),
    0,
  );
export const zoomTo = (v: View, i: number): void => {
  v.zoom = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i))];
};

/** One step in or out. What is under this pixel stays there. */
export function zoomAt(v: View, dir: number, x: number, y: number): void {
  const i = zoomStep(v);
  const n = Math.max(0, Math.min(ZOOMS.length - 1, i + dir));
  if (ZOOMS[n] === v.zoom) {
    return;
  }
  const a = v.flat(x, y, 0);
  zoomTo(v, n);
  v.camera();
  const b = v.flat(x, y, 0);
  v.center(v.tx + a.x - b.x, v.tz + a.z - b.z);
}

/** Moves the map by pixels. */
export function pan(v: View, dx: number, dy: number): void {
  const k = 1 / (PPU * v.zoom);
  const a = dx * k * S;
  const b = dy * k * S * 2;
  v.center(v.tx + a + b, v.tz - a + b);
}

/** Scrolls with the keys that are down, and with the mouse at the edge of the page. */
export function scroll(g: Battle, dt: number): void {
  if (g.dialog) {
    return;
  }
  const { keys, pointer: p } = g;
  const down = (arrow: string, letter: string) => (keys.has(arrow) || keys.has(letter) ? 1 : 0);
  let dx = down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA');
  let dy = down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW');
  const led = !!g.show && g.show.watching.by !== 'hand'; // a mouse that rests at the edge does not take the camera
  if (p.edge && !led && !p.drag?.mid && matchMedia('(pointer: fine)').matches) {
    dx += (p.x >= innerWidth - 3 ? 1 : 0) - (p.x <= 2 ? 1 : 0);
    dy += (p.y >= innerHeight - 3 ? 1 : 0) - (p.y <= 2 ? 1 : 0);
  }
  if (dx || dy) {
    const by = SCROLL * Math.max(1, g.w.N / WIDE) * dt;
    pan(g.v, dx * by, dy * by * 0.8);
  }
}
