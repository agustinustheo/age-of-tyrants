// The map in the corner.
import type { ResourceType } from '@tyrants/sim';
import { BUILDINGS, UNITS } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import { giveOrder } from '../game/orders.ts';
import { $, context } from '../page/dom.ts';
import { terrainImage } from './terrain.ts';

const RESOURCE: Partial<Record<ResourceType, string>> = {
  gold: '#ffd84a',
  stone: '#d5d8dc',
  relic: '#ff9a2e',
  berry: '#e05a66',
  fish: '#cfe9ff',
};
/**
 * Pixels of the page that a mark is wide at least, so that units on a large map can be seen on a phone as well: units,
 * animals, resources and buildings, and walls.
 */
const LEAST = { unit: 2.4, animal: 1.5, find: 1.3, building: 3, wall: 0.9 };
/** Milliseconds an alarm blinks. */
const PING = 3500;

export class Minimap {
  private readonly g: Battle;
  private readonly canvas = $<HTMLCanvasElement>('#mini');
  /** The land, and the fog over it, one pixel for each tile. */
  private land = document.createElement('canvas');
  private readonly fog = document.createElement('canvas');
  private fogData = new ImageData(1, 1);
  private pings: { x: number; z: number; t: number }[] = [];
  /** Tiles that one pixel of the page is wide, and pixels of the canvas. */
  private px = 1;
  private dots = 1;

  constructor(g: Battle) {
    this.g = g;
    this.listen();
  }

  start(): void {
    const { map, N } = this.g.w;
    this.pings = [];
    this.land = terrainImage(map);
    this.fog.width = this.fog.height = N;
    this.fogData = context(this.fog).createImageData(N, N);
  }

  ping(x: number, z: number): void {
    this.pings.push({ x, z, t: performance.now() });
  }

  draw(): void {
    const { w, v } = this.g;
    const { width: W, height: H } = this.canvas;
    const N = w.N;
    const x = context(this.canvas);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    const wide = this.canvas.clientWidth || W;
    this.px = (2 * N) / wide;
    this.dots = W / wide;
    x.imageSmoothingEnabled = true;
    x.setTransform(W / 2 / N, H / 2 / N, -W / 2 / N, H / 2 / N, W / 2, 0);
    x.drawImage(this.land, 0, 0);
    for (const r of w.ress) {
      const c = RESOURCE[r.type];
      if (c) {
        x.fillStyle = c;
        const s = Math.max(1.6, LEAST.find * this.px);
        x.fillRect(r.x - s / 2, r.z - s / 2, s, s);
      }
    }
    x.drawImage(this.paintFog(), 0, 0);
    this.drawArmies(x);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const to = (a: number, b: number): [number, number] => [
      W / 2 + ((a - b) * W) / 2 / N,
      ((a + b) * H) / 2 / N,
    ];
    if (v.corners.length) {
      outline(
        x,
        W,
        H,
        v.corners.map(([a, b]) => to(a, b)),
        1.5 * this.dots,
      );
    }
    this.drawPings(x, to);
  }

  private paintFog(): HTMLCanvasElement {
    const { w, v } = this.g;
    const { exp, vis } = w.players[v.me];
    const d = this.fogData;
    for (let i = 0; i < w.N * w.N; i++) {
      d.data[i * 4 + 3] = v.reveal ? 0 : exp[i] ? (vis[i] ? 0 : 95) : 255;
    }
    context(this.fog).putImageData(d, 0, 0);
    return this.fog;
  }

  private drawArmies(x: CanvasRenderingContext2D): void {
    const { w, v, sel } = this.g;
    const { me } = v; // someone who watches can look through the eyes of any player
    for (const b of w.blds) {
      if (v.reveal || (b.known ?? 0) & (1 << me) || w.sees(me, b)) {
        x.fillStyle = w.players[b.owner].color;
        const { wall } = BUILDINGS[b.type];
        const least = this.px * (wall ? LEAST.wall : LEAST.building);
        const a = Math.max(least, b.w + (wall ? 0 : 1));
        const c = Math.max(least, b.d + (wall ? 0 : 1));
        x.fillRect(b.x - a / 2, b.z - c / 2, a, c);
      }
    }
    for (const u of w.units) {
      if (u.inside || (!u.owner && UNITS[u.type].cat === 'animal' && !UNITS[u.type].food)) {
        continue;
      }
      if (!v.reveal && u.owner !== me && !w.sees(me, u)) {
        continue;
      }
      x.fillStyle = sel.has(u.id) ? '#fff' : u.owner ? w.players[u.owner].color : '#b9a27a';
      const s = u.owner
        ? Math.max(1.9, LEAST.unit * this.px)
        : Math.max(1.2, LEAST.animal * this.px);
      x.fillRect(u.x - s / 2, u.z - s / 2, s, s);
    }
  }

  private drawPings(
    x: CanvasRenderingContext2D,
    to: (a: number, b: number) => [number, number],
  ): void {
    const now = performance.now();
    this.pings = this.pings.filter((q) => now - q.t < PING);
    for (const q of this.pings) {
      const [a, b] = to(q.x, q.z);
      const k = ((now - q.t) % 900) / 900;
      x.strokeStyle = '#ff4a35';
      x.lineWidth = 2.5 * this.dots;
      x.beginPath();
      x.arc(a, b, (3 + 15 * (1 - k)) * this.dots, 0, 7);
      x.stroke();
    }
  }

  /** A click moves the camera, the right button or a waiting order sends the units. */
  private listen(): void {
    const { g, canvas } = this;
    const at = (e: PointerEvent): [x: number, z: number] => {
      const r = canvas.getBoundingClientRect();
      const a = ((e.clientX - r.left) / r.width) * 2 - 1;
      const b = ((e.clientY - r.top) / r.height) * 2;
      return [((b + a) * g.w.N) / 2, ((b - a) * g.w.N) / 2];
    };
    let drag = false;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      const [x, z] = at(e);
      if (x < 0 || z < 0 || x > g.w.N || z > g.w.N) {
        return;
      }
      if (g.show && e.button) {
        return;
      }
      if (e.button === 2 || (g.mode && g.mode.t !== 'build')) {
        giveOrder(g, x, z, null, e.shiftKey);
      } else {
        drag = true;
        canvas.setPointerCapture(e.pointerId);
        g.v.center(x, z);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        g.v.center(...at(e));
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(t, () => {
        drag = false;
      });
    }
  }
}

/** What the camera sees, kept inside the diamond of the map. */
function outline(
  x: CanvasRenderingContext2D,
  W: number,
  H: number,
  corners: [number, number][],
  thick: number,
): void {
  x.save();
  x.beginPath();
  x.moveTo(W / 2, 0);
  x.lineTo(W, H / 2);
  x.lineTo(W / 2, H);
  x.lineTo(0, H / 2);
  x.clip();
  x.strokeStyle = '#fff';
  x.lineWidth = thick;
  x.beginPath();
  for (const [a, b] of corners) {
    x.lineTo(a, b);
  }
  x.closePath();
  x.stroke();
  x.restore();
}
