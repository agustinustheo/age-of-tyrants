// Moves the camera. Near places it glides to, with a soft start and a soft stop. Far places it cuts to, behind a short
// dark blink. It works on the plane of the screen, where one tile is as long to the side as it is up, and keeps below
// limits of speed and acceleration that belong to the size of the window.
import type { Point } from '@tyrants/sim';
import type { Kind } from './story.ts';

/** Pixels of a tile at zoom 1, as in view/projection.ts. */
const PPU = 56;
const H = Math.SQRT1_2;
/** How far up the screen a step on the ground goes. */
const TILT = 0.5;

/** Zooms at which the painted sprites look clean. */
export const LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
/** Fastest move, in short sides of the window a second, and how long it takes to reach it. */
export const FASTEST = 0.55;
const RAMP = 0.9;
/** Seconds the blink takes to close and to open. */
const CLOSE = 0.12;
const OPEN = 0.26;
/** Shares of the short side around the middle in which a crowd may move before the camera does. */
const CALM = 0.045;
/** How far from the middle a subject may be, as a share of the window, to keep the edge of the map out. */
const ASIDE = 0.21;
/** Tiles a second a quiet picture slides. */
const DRIFT = 0.2;
const SLIDES: readonly Spot2[] = [
  [1, 0.25],
  [-0.8, 0.4],
  [0.7, -0.45],
  [-1, -0.2],
];
type Spot2 = readonly [a: number, b: number];

export interface Aim extends Point {
  r: number;
  kind: Kind;
  /** Units in it. */
  n: number;
  /** A closer look at the middle of it. */
  close?: boolean;
}

/** The window. */
export interface Frame {
  w: number;
  h: number;
}

export const toPlane = (p: Point): [a: number, b: number] => [
  (p.x - p.z) * H,
  -(p.x + p.z) * H * TILT,
];
export const toGround = (a: number, b: number): Point => {
  const d = a / H;
  const s = -b / (H * TILT);
  return { x: (s + d) / 2, z: (s - d) / 2 };
};

/**
 * The zoom for something of this size. The subject fits the middle part of the picture whether the window is wide,
 * square or tall.
 */
export function zoomFor({ r, kind, n, close }: Aim, { w, h }: Frame): number {
  /** In a tall picture a crowd may fill the whole width. There is room above and below to see where it is. */
  const tall = h > w * 1.3;
  const wide = (w * (tall ? 0.48 : 0.38)) / ((r + 0.8) * PPU);
  const high = (Math.min(h, w * 1.25) * 0.38) / ((r * TILT + 1.2) * PPU);
  const short = Math.min(w, h);
  /** A small window comes closer to nothing: it would lose sight of where it is. */
  const roomy = short >= 860 ? 1.5 : short >= 560 ? 1.25 : 1;
  const most =
    kind === 'first' || kind === 'relic'
      ? roomy
      : n >= 30
        ? 1
        : kind === 'town' || kind === 'defeat' || kind === 'end' || kind === 'age'
          ? Math.min(1.25, roomy)
          : roomy;
  const want = Math.min(wide, high, most) + 1e-6;
  /** From further away nobody would see who fights. Then the middle of it is enough. */
  const least = tall && short >= 900 ? 2 : short >= 560 ? 1 : 0;
  const i = Math.max(
    least,
    LEVELS.findLastIndex((z) => z <= want),
  );
  return LEVELS[close && LEVELS[i] < roomy ? i + 1 : i];
}

export class Crane {
  x = 0;
  z = 0;
  zoom = 1;
  /** 0 to 1: how dark the blink is now. */
  veil = 0;
  /** Cuts and the longest speed so far, for reports. In pixels a second. */
  speed = 0;
  private a = 0;
  private b = 0;
  private va = 0;
  private vb = 0;
  /** Where the subject is, smoothed, and how fast it moves. */
  private ta = 0;
  private tb = 0;
  private sa = 0;
  private sb = 0;
  /** A cut on its way. */
  private cut: { aim: Aim; t: number } | null = null;
  private slide: Spot2 | null = null;
  private slid = 0;
  private count = 0;
  private from = 1;
  private to = 1;
  private zt = 1;
  /** Seconds another zoom has been wanted, and since the last one. */
  private odd = 0;
  private since = 99;
  /** Tiles along a side of the map. */
  private readonly N: number;

  constructor(N = 1e9) {
    this.N = N;
  }

  /** Puts the camera there without a move, as when somebody else has moved it. */
  set(x: number, z: number, zoom: number): void {
    this.x = x;
    this.z = z;
    [this.a, this.b] = [this.ta, this.tb] = toPlane({ x, z });
    this.va = this.vb = this.sa = this.sb = 0;
    this.zoom = this.from = this.to = zoom;
    this.zt = 1;
    this.odd = 0;
    this.since = 99;
    this.cut = null;
    this.veil = 0;
    this.slide = null;
  }

  /** Begins a new shot. Answers whether it cuts there. */
  go(aim: Aim, f: Frame): boolean {
    const [a, b] = toPlane(aim);
    const zoom = zoomFor(aim, f);
    const k = PPU * Math.min(zoom, this.zoom);
    const near = Math.abs(a - this.a) * k < f.w * 0.75 && Math.abs(b - this.b) * k < f.h * 0.75;
    // in a tall window a step to the side is a long way
    const short = Math.hypot(a - this.a, b - this.b) * k < Math.min(f.w, f.h) * 1.1;
    this.count++;
    this.slid = 0;
    const alive = aim.kind !== 'march' && aim.kind !== 'sail' && aim.n < 3;
    this.slide = alive ? SLIDES[this.count % SLIDES.length] : null;
    if (near && short) {
      this.cut = null;
      this.veil = 0;
      this.turn(zoom);
      return false;
    }
    this.cut = { aim, t: 0 };
    return true;
  }

  private turn(zoom: number): void {
    if (zoom !== this.to) {
      this.from = this.zoom;
      this.to = zoom;
      this.zt = 0;
      this.since = 0;
    }
    this.odd = 0;
  }

  /** Follows its subject for dt seconds. */
  move(aim: Aim, f: Frame, dt: number): void {
    if (dt <= 0) {
      return;
    }
    if (this.cut) {
      this.blink(aim, f, dt);
      if (this.cut && this.cut.t < CLOSE) {
        this.steer(null, f, dt); // the old picture comes to rest
        return;
      }
    } else if (this.veil > 0) {
      this.veil = Math.max(0, this.veil - dt / OPEN);
    }
    this.steer(aim, f, dt);
    this.focus(aim, f, dt);
  }

  private blink(aim: Aim, f: Frame, dt: number): void {
    const { cut } = this;
    if (!cut) {
      return;
    }
    cut.t += dt;
    this.veil = Math.min(1, cut.t / CLOSE);
    if (cut.t >= CLOSE) {
      this.cut = null;
      const at = this.frameUp(aim, f, zoomFor(aim, f));
      const g = toGround(at[0], at[1]);
      const { slide } = this;
      this.set(g.x, g.z, zoomFor(aim, f));
      this.slide = slide;
      this.veil = 1;
    }
  }

  /** Where to look for this subject: a little above its feet, and with room to slide. */
  private frameUp(aim: Aim, f: Frame, zoom: number): [a: number, b: number] {
    const [a, b] = this.inward(aim, f, zoom);
    const s = this.slide;
    const d = s ? Math.min(1.2, this.slid) - 0.6 : 0;
    return [a + (s?.[0] ?? 0) * d, b + 0.45 + (s?.[1] ?? 0) * d];
  }

  /** Turns away from the nothing beyond the edge of the map, as far as the subject stays in the middle part. */
  private inward(aim: Aim, f: Frame, zoom: number): [a: number, b: number] {
    const [a, b] = toPlane(aim);
    const k = PPU * zoom;
    const m = (f.w / 2 / k) * H + (f.h / 2 / k) * H * 2;
    const off = (v: number) => (m * 2 > this.N ? 0 : clampTo(v, m, this.N - m) - v);
    const [da, db] = toPlane({ x: off(aim.x), z: off(aim.z) });
    const side = Math.abs(da) / ((f.w * ASIDE) / k);
    const up = Math.abs(db) / ((f.h * ASIDE) / k);
    const share = 1 / Math.max(1, side, up);
    return [a + da * share, b + db * share];
  }

  private steer(aim: Aim | null, f: Frame, dt: number): void {
    const side = Math.min(f.w, f.h) / (PPU * this.zoom);
    const V = side * FASTEST;
    const A = V / RAMP;
    let wa = 0;
    let wb = 0;
    if (aim) {
      if (this.slide) {
        this.slid += dt * DRIFT;
      }
      const [a, b] = this.frameUp(aim, f, this.to);
      const calm = this.slide ? 0 : side * CALM;
      const off = Math.hypot(a - this.ta, b - this.tb);
      if (off > calm) {
        const k = ((off - calm) / off) * (1 - Math.exp(-dt / 0.45));
        const [da, db] = [(a - this.ta) * k, (b - this.tb) * k];
        this.ta += da;
        this.tb += db;
        const m = 1 - Math.exp(-dt / 0.6);
        const top = V * 0.7;
        this.sa += (clamp(da / dt, top) - this.sa) * m;
        this.sb += (clamp(db / dt, top) - this.sb) * m;
      } else {
        const m = Math.exp(-dt / 0.6);
        this.sa *= m;
        this.sb *= m;
      }
      const da = this.ta - this.a;
      const db = this.tb - this.b;
      const d = Math.hypot(da, db);
      if (d > 1e-4) {
        // slow enough to stop in time
        const v = Math.min(V, d * 1.7, Math.sqrt(2 * 0.5 * A * d));
        wa = (da / d) * v + this.sa * 0.85;
        wb = (db / d) * v + this.sb * 0.85;
      }
    }
    const w = Math.hypot(wa, wb);
    if (w > V) {
      wa *= V / w;
      wb *= V / w;
    }
    const ca = wa - this.va;
    const cb = wb - this.vb;
    const c = Math.hypot(ca, cb);
    const most = A * dt;
    const k = c > most ? most / c : 1;
    this.va += ca * k;
    this.vb += cb * k;
    this.a += this.va * dt;
    this.b += this.vb * dt;
    this.speed = Math.hypot(this.va, this.vb) * PPU * this.zoom;
    const g = toGround(this.a, this.b);
    this.x = g.x;
    this.z = g.z;
  }

  /** Changes the zoom when another one has been better for a while, and then in one slow move. */
  private focus(aim: Aim, f: Frame, dt: number): void {
    this.since += dt;
    const want = zoomFor(aim, f);
    this.odd = want === this.to ? 0 : this.odd + dt;
    if (this.odd > (want < this.to ? 1.2 : 3) && this.since > 7) {
      this.turn(want);
    }
    if (this.zt < 1) {
      this.zt = Math.min(1, this.zt + dt / 1.8);
      const e = this.zt * this.zt * (3 - 2 * this.zt);
      this.zoom = this.zt < 1 ? this.from * (this.to / this.from) ** e : this.to;
    }
  }
}

const clampTo = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
