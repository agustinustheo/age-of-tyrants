// How the painted sheet is laid out. In each cell u runs round the body with the front at .5, and v from bottom to top.

export const CELLS = [
  'face',
  'beard',
  'elder',
  'skull',
  'hood',
  'tunic',
  'skirt',
  'mail',
  'plate',
  'jerkin',
  'robe',
  'fur',
  'lamellar',
  'cloth',
  'sleeve',
  'bare',
  'plateArm',
  'mailArm',
  'hose',
  'boot',
  'greave',
  'dome',
  'greatHelm',
  'kabuto',
  'straw',
  'kite',
  'buckler',
  'ribs',
  'wood',
  'woman',
] as const;
export type Cell = (typeof CELLS)[number];
/** Pixels along the side of a cell. */
export const N = 160;

export const COLS = 6;

export const ROWS = 5;

// cell coordinates to sheet coordinates, kept clear of the neighbours
export const at = (cell: Cell, u: number, v: number): [number, number] => {
  const i = CELLS.indexOf(cell);
  const q = (t: number): number => 0.03 + 0.94 * Math.min(1, Math.max(0, t));
  return [((i % COLS) + q(u)) / COLS, (((i / COLS) | 0) + q(v)) / ROWS];
};
/** Plain pixels, ready to become a texture. */
export interface Picture {
  px: Uint8Array<ArrayBuffer>;
  w: number;
  h: number;
}
