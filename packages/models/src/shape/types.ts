// What the models are made of. +z is forward, the ground is y = 0 and one unit is one tile.
import type { Cell } from '../paint/sheet.ts';

/** [x, y, z]. A ring of a tube is longer: [x, y, z, half width, half height]. */
export type Vec = number[];
/** Linear red, green and blue. */
export type Rgb = number[];
/** A CSS colour or linear rgb. */
export type Colour = string | Rgb;
/** An animated pivot: [channel of `A`, x, y, z, how strongly it moves]. `abs` marks one that is in model space already. */
export interface Joint extends Array<number> {
  abs?: boolean;
}
/** The tables say 1 for yes. */
export type Flag = boolean | number;

/** What every shape may say about its surface. */
export interface Surface {
  /** A material of `M`. */
  m?: number;
  /** How much of the player's colour it takes, 0 to 1. */
  team?: number;
  a?: Joint | null;
  b?: Joint | null;
  /** Only shown for this kind of work (the villager's tools). */
  v?: number;
  /** How much it bobs with each step. */
  bob?: number;
  /** Wears this cell of the painted sheet. */
  cell?: Cell;
}
export interface FaceOptions extends Surface {
  c?: Colour | Colour[] | ((point: Vec, corner: number) => Colour);
  /** Animation weight of each corner. */
  w?: (number | undefined)[];
  /** Where each corner lies on the painted cell. */
  uv?: Vec[];
}
export interface BoxOptions extends FaceOptions {
  /** Size of the top, against the base. */
  t?: number;
  tz?: number;
  /** Turned by [x, y, z]. */
  r?: Vec;
  /** No bottom. */
  nob?: Flag;
}
export interface CylOptions extends FaceOptions {
  /** Sides. */
  s?: number;
  /** Turns the first side. */
  off?: number;
  r?: Vec;
  flat?: Flag;
  /** No lid. */
  open?: Flag;
  /** Has a bottom. */
  bot?: Flag;
}
export interface BallOptions extends FaceOptions {
  s?: number;
  k?: number;
  half?: Flag;
  r?: Vec;
  /** How uneven it is. */
  lump?: number;
  seed?: number;
  /** Which part of the cell it wears, from bottom to top. */
  vr?: Vec;
}
export interface TubeOptions extends Surface {
  /** The angle is 0 at the top. */
  c?: Colour | ((t: number, angle: number, ring: number) => Colour);
  /** Animation weight along the tube. */
  w?: (t: number) => number;
  s?: number;
  open?: Flag;
  vr?: Vec;
  /** The heights that are the bottom and top of the cell. */
  vy?: Vec;
}
export interface RodOptions extends TubeOptions {
  r1?: number;
}
export interface ConeOptions extends TubeOptions {
  r2?: number;
  bend?: Vec;
}
export interface GridOptions extends FaceOptions {
  flip?: Flag;
  /** Weighs the animation. */
  W?: (u: number, v: number) => number;
  /** Where a point lies on the painted cell. */
  at?: (u: number, v: number) => Vec;
  /** Paints the other side. */
  back?: FaceOptions | true;
}
export interface FlagOptions extends FaceOptions {
  /** How deep the tail is cut. */
  tail?: number;
}
/** Where a part is put, and what everything drawn there has in common. */
export interface Placing extends Surface {
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number | Vec;
  c?: Colour;
}

/** What the skin painter needs to know about a sculpted animal. */
export interface Hide {
  /** Vertices, triangles and what they belong to. */
  V: number[];
  T: number[];
  tag: Tag[];
  /** Five numbers a vertex: colour, how much of it, and how open to the light. */
  C: number[];
  paint: Painter;
  x: number;
  y: number;
  z: number;
  s: number;
}
/** A hide with its points and normals, ready to paint. */
export interface FlatHide extends Hide {
  P: number[];
  N: number[];
}
export type Tag = 0 | 'body' | 'neck' | 'tail' | 'head' | 'jaw' | 'foot' | 'dome';
export interface Skin {
  bob: number;
  tag: Tag;
  /** Colour of its own, and how much of it. */
  c: Rgb | null;
  cw: number;
  a?: Joint | null;
  b?: Joint | null;
}
/** Colour of the skin at a point. `ao`: how open to the light; `cav`: how hollow, only known when painting. */
export type Painter = (
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  sk: Pick<Skin, 'tag' | 'c' | 'cw'>,
  ao: number,
  cav?: number,
) => Rgb;
