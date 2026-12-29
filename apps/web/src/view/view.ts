// 2.5D view of a World: a fixed isometric camera, painted ground, and sprites sorted by where they stand.
// It never changes the simulation. This file holds the state; what it draws is in the files beside it.
import type { NatureModel, UnitModel } from '@tyrants/models';
import { U as UNI, unitOf } from '@tyrants/models';
import type {
  Biome,
  BuildingId,
  Entity,
  FactionId,
  GameEvent,
  Point,
  Unit,
  World,
} from '@tyrants/sim';
import { BUILDINGS, MAPS, UNITS } from '@tyrants/sim';
import * as THREE from 'three';
import { drawBuildings, drawRuins } from './buildings.ts';
import { aimCamera, flat, groundAt, inView, screenAt } from './camera.ts';
import { showEvent } from './effects.ts';
import { Closeups, SHARPER } from './closeups.ts';
import { Fog } from './fog.ts';
import { Hidden } from './hidden.ts';
import { paintGround, paintWater } from './ground.ts';
import { letGo } from './let-go.ts';
import type { Ghost, OrderMark, Reach } from './marks.ts';
import { drawFlag, drawGhosts, drawOrderMarks } from './marks.ts';
import { drawMissiles } from './missiles.ts';
import { Particles } from './particles.ts';
import type { Shown } from './picking.ts';
import { pick, under } from './picking.ts';
import { VIEW } from './projection.ts';
import type { Corpse, FelledTree, Ruin } from './remains.ts';
import { drawCorpses, drawFelledTrees } from './remains.ts';
import type { Marks } from './rings.ts';
import { outlineMarks, plotMarks, ringMarks, shadowMarks } from './rings.ts';
import { drawResources, drawTufts } from './scenery.ts';
import { dropSheets, hasSheet, sheetOf, touchSheet, trimIdleSheets, trimSheets } from './sheets.ts';
import type { Sheet } from './sprites/bake.ts';
import {
  bakeBuilding,
  bakeNature,
  bakeUnit,
  PER,
  tryBakeBuilding,
  tryBakeNature,
  tryBakeUnit,
} from './sprites/frames.ts';
import type { SpriteOptions } from './sprites/sprites.ts';
import { Sprites } from './sprites/sprites.ts';
import { closeStudio, openStudio } from './sprites/studio.ts';
import type { Clump } from './tufts.ts';
import { growTufts } from './tufts.ts';
import type { Stride } from './units.ts';
import { drawUnits, unitY } from './units.ts';

/** What the page adds to the picture. */
export interface FrameOptions {
  /** Ids of what is selected. */
  sel?: ReadonlySet<number>;
  /** Id of what is under the pointer. */
  hover?: number;
  /** Flags of rally points. */
  rally?: readonly (readonly [x: number, z: number, color: string])[];
  marks?: readonly OrderMark[];
  ghosts?: readonly Ghost[] | null;
  /** How far the selected unit or building shoots. */
  rangeOf?: Reach | null;
  /** Nothing but the picture: units behind a house stay hidden. */
  clean?: boolean;
  /** Speed of the battle, for the pace of steps. */
  speed?: number;
}

const EMPTY_SET: ReadonlySet<number> = new Set();

export class View {
  readonly r: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 700);
  world: World | null = null;
  /** The player who looks. */
  me = 1;
  /** Shows everything, without fog. */
  reveal = false;
  /** Also keeps what falls out of sight, for a camera that jumps to where something just happened. */
  everywhere = false;

  // ---- the camera
  /** Size of the canvas. */
  w = 1;
  h = 1;
  zoom = 1;
  /** The tile it looks at. */
  tx = 48;
  tz = 48;
  shake = 0;
  /** The same on the camera's plane, and the edges of the picture as x - z and x + z. */
  ca = 0;
  cb = 0;
  u0 = 0;
  u1 = 0;
  v0 = 0;
  v1 = 0;
  /** The corners of the picture on the ground. */
  corners: (readonly [x: number, z: number])[] = [];

  // ---- what is drawn
  biome: Biome = 'steppe';
  tufts: Clump[] = [];
  /** Everything on the screen in the last frame, for the pointer and the health bars. */
  readonly shown: Shown[] = [];
  /** The range that is shown, for the page to draw. */
  reach: Reach | null = null;
  readonly strides = new Map<number, Stride>();
  corpses: Corpse[] = [];
  fellers: FelledTree[] = [];
  ruins: Ruin[] = [];
  readonly fx: Particles;
  readonly ring: Marks;
  readonly outline: Marks;
  readonly shade: Marks;
  /** The outline of a building to be placed: nothing covers it. */
  readonly plot: Marks;
  readonly hidden = new Hidden();
  private readonly closeups = new Closeups();
  /** Id of what is under the pointer, or 0. */
  hover = 0;
  private fog: Fog | null = null;
  private land: THREE.Group | null = null;
  private sprites: Record<string, Sprites> = {};
  private readonly splitUnits = new Set<string>();
  private frameNow = 0;
  private lastTrim = 0;
  private readonly marks: Marks[];
  private readonly onLost = (e: Event): void => e.preventDefault();
  private readonly onRestored = (): void => {
    this.shown.length = 0;
    this.dropSprites();
    dropSheets();
    this.fog?.forceUpload();
  };

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.r.setClearColor('#000');
    this.r.sortObjects = true;
    openStudio(this.r);
    // phones drop the graphics of a tab in the background; preventDefault lets WebGL restore it
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.fx = new Particles(this.scene);
    this.ring = ringMarks(this.scene);
    this.shade = shadowMarks(this.scene);
    this.outline = outlineMarks(this.scene);
    this.plot = plotMarks(this.scene);
    this.marks = [this.ring, this.outline, this.shade, this.plot];
    this.resize();
  }

  /** One canvas pixel per CSS pixel: sprites stay pixel-exact on every display. */
  resize(w = innerWidth, h = innerHeight): void {
    this.w = w;
    this.h = h;
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    VIEW.uVP.value.set(w, h);
  }

  start(world: World, me: number): void {
    this.stopWorld();
    this.world = world;
    this.me = me;
    this.biome = MAPS[world.map.kind].biome;
    this.fx.snow = this.biome === 'snow';
    this.fog = new Fog(world.N);
    this.fog.update(world.players[me], this.reveal, 1, world.tick);
    this.land = new THREE.Group();
    this.scene.add(this.land);
    this.land.add(paintGround(world, this.biome));
    const water = paintWater(world, this.biome);
    if (water) {
      this.land.add(water);
    }
    this.tufts = growTufts(world, this.biome);
    const s = world.map.starts[me - 1] || world.map.starts[0];
    this.tx = s.x;
    this.tz = s.z + 1;
  }

  stopWorld(): void {
    if (this.land) {
      letGo(this.land);
      this.scene.remove(this.land);
      this.land = null;
    }
    this.fog?.dispose();
    this.fog = null;
    this.shown.length = 0;
    this.dropSprites();
    this.strides.clear();
    this.corpses = [];
    this.fellers = [];
    this.ruins = [];
    this.hidden.clear();
    this.fx.clear();
    this.world = null;
    trimSheets();
  }

  dispose(): void {
    this.stopWorld();
    const canvas = this.r.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.fx.dispose();
    this.marks.forEach((m) => m.dispose());
    closeStudio(this.r);
    dropSheets();
    this.r.dispose();
  }

  private dropSprites(): void {
    for (const k in this.sprites) {
      this.sprites[k].dispose();
    }
    this.sprites = {};
    this.splitUnits.clear();
    this.closeups.clear();
  }

  // ---- sprites by what they show
  private sheet(key: string, make: () => Sheet, layer: number, o: SpriteOptions): Sprites {
    const existing = this.sprites[key];
    if (existing) {
      touchSheet(key, this.frameNow);
      return existing;
    }
    return (this.sprites[key] = new Sprites(
      this.scene,
      sheetOf(key, make, this.frameNow),
      layer,
      o,
    ));
  }

  /**
   * The pictures of a unit, and the number of the first one in them: up close every direction has a sheet of its own.
   * `vr` picks the tools a villager holds.
   */
  unit(t: UnitModel, vr = 0, dir?: number): [pictures: Sprites, first: number] {
    const d = (unitOf(t) ?? UNITS.villager).domain;
    const ground = d !== 'air' && d !== 'water';
    const layer = d === 'air' ? 9 : 7;
    const o = { unit: ground, shadow: ground };
    const key = `u${t}${vr}`;
    if (dir !== undefined) {
      const near = this.closeups.get(
        `${key}/${dir}`,
        () => tryBakeUnit(t, vr, SHARPER, dir),
        (s) => new Sprites(this.scene, s, layer, o),
      );
      if (near) {
        return [near, dir * PER];
      }
      if (this.splitUnits.has(key)) {
        return [this.sheet(`${key}/${dir}`, () => bakeUnit(t, vr, 1, dir), layer, o), dir * PER];
      }
      if (!this.sprites[key] && !hasSheet(key)) {
        const full = tryBakeUnit(t, vr, 1, undefined, 4096);
        if (!full) {
          this.splitUnits.add(key);
          return [this.sheet(`${key}/${dir}`, () => bakeUnit(t, vr, 1, dir), layer, o), dir * PER];
        }
        return [this.sheet(key, () => full, layer, o), 0];
      }
    }
    return [this.sheet(key, () => bakeUnit(t, vr), layer, o), 0];
  }

  building(t: BuildingId, style: FactionId, rot: 0 | 1): Sprites {
    const flat = !!BUILDINGS[t].walk;
    return this.sharp(
      `b${t}${style}${rot}`,
      () => bakeBuilding(t, style, rot),
      () => tryBakeBuilding(t, style, rot, SHARPER),
      flat ? 2 : 5,
      { flat },
    );
  }

  /** The sheet that says where the picture of a building is solid. */
  outlineOf(t: BuildingId, style: FactionId, rot: 0 | 1): Sheet {
    return sheetOf(`b${t}${style}${rot}`, () => bakeBuilding(t, style, rot), this.frameNow);
  }

  nature(k: NatureModel, v: number): Sprites {
    const flat = k === 'tuft';
    return this.sharp(
      `n${k}${v}`,
      () => bakeNature(k, v),
      () => tryBakeNature(k, v, SHARPER),
      flat ? 3 : 5,
      { flat, shadow: !flat && k !== 'fish' },
    );
  }

  /** The sharper sheet when the camera is close and it is ready, or else the usual one. */
  private sharp(
    key: string,
    make: () => Sheet,
    makeSharp: () => Sheet | null,
    layer: number,
    o: SpriteOptions,
  ): Sprites {
    return (
      this.closeups.get(key, makeSharp, (s) => new Sprites(this.scene, s, layer, o)) ??
      this.sheet(key, make, layer, o)
    );
  }

  // ---- the camera and the pointer
  camera(): void {
    aimCamera(this);
  }

  center(x: number, z: number): void {
    const N = this.world?.N ?? 0;
    this.tx = Math.max(1, Math.min(N - 1, x));
    this.tz = Math.max(1, Math.min(N - 1, z));
  }

  flat(mx: number, my: number, y: number): Point {
    return flat(this, mx, my, y);
  }

  ground(mx: number, my: number): Point {
    return this.world ? groundAt(this, this.world, mx, my) : flat(this, mx, my, 0);
  }

  screen(x: number, y: number, z: number): [x: number, y: number] {
    return screenAt(this, x, y, z);
  }

  inView(x: number, z: number, m = 2): boolean {
    return inView(this, x, z, m);
  }

  /** Does the player see this spot now? */
  seesSpot(x: number, z: number): boolean {
    const w = this.world;
    if (this.reveal || !w) {
      return this.reveal;
    }
    const tile = (a: number) => Math.max(0, Math.min(w.N - 1, a)) | 0;
    return !!w.players[this.me].vis[tile(z) * w.N + tile(x)];
  }

  pick(
    mx: number,
    my: number,
    grow = 0,
    skip: ((e: Entity) => boolean) | null = null,
  ): Entity | null {
    return pick(this, mx, my, grow, skip);
  }

  /** Everything under this pixel, what is picked first at the front. */
  under(mx: number, my: number, grow = 0): Entity[] {
    return under(this, mx, my, grow);
  }

  unitY(u: Unit, x: number, z: number): number {
    return this.world ? unitY(this.world, u, x, z) : 0;
  }

  // ---- drawing
  event(e: GameEvent): void {
    if (this.world) {
      showEvent(this, this.world, e);
    }
  }

  /** alpha is how far the picture is between the last two ticks, dt the seconds since the last picture. */
  frame(alpha: number, dt: number, o: FrameOptions = {}): void {
    const w = this.world;
    if (!w || this.r.getContext().isContextLost()) {
      return;
    }
    const { sel = EMPTY_SET, speed = 1 } = o;
    const frameDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    this.frameNow = performance.now() / 1000;
    UNI.uTime.value += frameDt;
    const t = UNI.uTime.value;
    aimCamera(this, frameDt);
    this.fog?.update(w.players[this.me], this.reveal, Math.min(1, frameDt * 5), w.tick);
    this.shown.length = 0;
    this.hover = o.clean ? 0 : (o.hover ?? 0);
    this.closeups.begin(this.zoom);
    this.fx.far = this.zoom < 0.4;
    for (const k in this.sprites) {
      this.sprites[k].begin();
    }
    for (const m of this.marks) m.begin();
    drawTufts(this, w);
    drawResources(this, w, sel, t);
    drawRuins(this, frameDt);
    drawBuildings(this, w, sel, t, frameDt);
    drawUnits(this, w, sel, alpha, frameDt, speed);
    drawCorpses(this, w, frameDt);
    drawFelledTrees(this, w, frameDt);
    drawMissiles(this, w, alpha);
    this.reach = o.rangeOf ?? null;
    for (const [x, z, c] of o.rally ?? []) {
      drawFlag(this, w, x, z, c);
    }
    drawOrderMarks(this, w, o.marks ?? []);
    drawGhosts(this, w, o.ghosts ?? []);
    for (const k in this.sprites) {
      this.sprites[k].end(!o.clean);
    }
    this.closeups.end(!o.clean);
    for (const m of this.marks) m.end();
    this.fx.step(frameDt);
    this.r.render(this.scene, this.cam);
    if (this.frameNow - this.lastTrim > 2) {
      this.lastTrim = this.frameNow;
      trimIdleSheets(this.frameNow, (k) => {
        if (this.sprites[k]) {
          this.sprites[k].dispose();
          delete this.sprites[k];
        }
      });
    }
  }
}
