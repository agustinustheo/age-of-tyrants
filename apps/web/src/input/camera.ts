// Moving the map and zooming.
import type { Battle } from '../game/game.ts';
import { PPU } from '../view/projection.ts';
import type { View } from '../view/view.ts';

/** Steps of a mouse wheel and of the keys. Fingers stop anywhere between the first and the last. */
export const ZOOMS = [0.25, 0.35, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;
/** The furthest and the closest a small screen for fingers goes. */
const ON_PHONES = [0.35, 3] as const;
/** This close to a step counts as standing on it. */
const ALMOST = 1.03;
const S = Math.SQRT1_2;
/** Pixels a second, and tiles along a side from which it goes faster, so that no map takes longer to cross. */
const SCROLL = 900;
const WIDE = 187;

export type Range = readonly [furthest: number, closest: number];
/** How far out and in this screen can go. */
export const zoomRange = (): Range =>
  matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 700
    ? ON_PHONES
    : [ZOOMS[0], ZOOMS[ZOOMS.length - 1]];

/** The next step in (1) or out (-1) from any zoom. */
export function nextZoom(zoom: number, dir: number, [least, most]: Range): number {
  const steps = ZOOMS.filter((z) => z >= least && z <= most);
  return dir > 0
    ? (steps.find((z) => z > zoom * ALMOST) ?? most)
    : (steps.findLast((z) => z < zoom / ALMOST) ?? least);
}

/** What the camera looks at and how big its picture is. A View is one. */
type Eye = Pick<View, 'w' | 'h' | 'zoom' | 'tx' | 'tz' | 'center'>;

/** Moves the map by pixels. */
export function pan(v: Eye, dx: number, dy: number): void {
  const k = 1 / (PPU * v.zoom);
  const a = dx * k * S;
  const b = dy * k * S * 2;
  v.center(v.tx + a + b, v.tz - a + b);
}

/** Zooms to z. What is under this pixel stays there, on a hill as well as in the valley. */
export function zoomTo(v: Eye, z: number, x: number, y: number, [least, most]: Range): void {
  const zoom = Math.max(least, Math.min(most, z));
  if (zoom === v.zoom) {
    return;
  }
  const by = zoom / v.zoom - 1;
  v.zoom = zoom;
  pan(v, (x - v.w / 2) * by, (y - v.h / 2) * by);
}

/** One step in or out. */
export function zoomAt(v: Eye, dir: number, x: number, y: number): void {
  const r = zoomRange();
  zoomTo(v, nextZoom(v.zoom, dir, r), x, y, r);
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
