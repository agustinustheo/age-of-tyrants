// Writes every model, its paint and the sheet people wear into one file for a game that is not written in TypeScript.
// apps/desktop/scripts/models.sh runs it. First a number and that many bytes of JSON, then what the JSON points at: each piece
// is packed with gzip. A model is its attributes one after another, as 32-bit numbers, and then its corners.
import { once } from 'node:events';
import { gzipSync } from 'node:zlib';
import type { FactionId } from '@tyrants/sim';
import { getDFGLUT } from 'three/src/renderers/shaders/DFGLUTData.js';
import * as models from '../src/index.ts';
import type { SkinPicture } from '../src/paint/skin.ts';
import { paintSkin } from '../src/paint/skin.ts';

const ATTRIBUTES = ['position', 'normal', 'color', 'aA', 'aB', 'aX', 'aV', 'aU'];

type Place = [at: number, bytes: number];
interface Painted {
  w: number;
  h: number;
  at: Place;
}
interface Model {
  corners: number;
  index: number;
  at: Place;
  /** The smallest and the largest x, y and z. */
  box: number[];
  skin?: Painted & Pick<SkinPicture, 'o' | 's' | 'r'>;
}

const pieces: Buffer[] = [];
let size = 0;
const keep = (...parts: (Float32Array | Uint32Array | Uint16Array | Uint8Array)[]): Place => {
  const raw = Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
  const piece = gzipSync(raw, { level: 9 });
  pieces.push(piece);
  size += piece.length;
  return [size - piece.length, piece.length];
};
const picture = ({ w, h, px }: models.Picture): Painted => ({
  w,
  h,
  at: keep(new Uint8Array(px)),
});

const all: Record<string, Model> = {};
function add(name: string, g: models.ModelGeometry): void {
  const index = Uint32Array.from(g.index?.array ?? []);
  const { hide } = g.userData;
  const paint = hide ? paintSkin(hide) : undefined;
  const { min, max } = g.boundingBox ?? {};
  all[name] = {
    corners: g.attributes.position.count,
    index: index.length,
    at: keep(...ATTRIBUTES.map((k) => new Float32Array(g.attributes[k].array)), index),
    box: [...(min?.toArray() ?? []), ...(max?.toArray() ?? [])],
    ...(paint ? { skin: { ...picture(paint), o: paint.o, s: paint.s, r: paint.r } } : {}),
  };
}

for (const u of models.UNIT_MODELS) {
  add(`u${u}`, models.unitGeo(u));
}
for (const n of models.NATURES) {
  for (const v of [0, 1, 2]) {
    add(`n${n}${v}`, models.natureGeo(n, v));
  }
}
for (const s of Object.keys(models.STYLES) as FactionId[]) {
  for (const b of models.BLD_MODELS) {
    add(`b${b}${s}`, models.buildingGeo(b, s));
  }
}
// how much a rough surface reflects at an angle, by three.js: pairs of 16-bit floats
const { data, width: w, height: h } = getDFGLUT().image;
const shine: Painted = { w, h, at: keep(data as Uint16Array) };
const livery = picture(models.paintLivery());
const head = Buffer.from(JSON.stringify({ livery, shine, models: all }));
const length = Buffer.alloc(4);
length.writeUInt32LE(head.length);
for (const part of [length, head, ...pieces]) {
  if (!process.stdout.write(part)) {
    await once(process.stdout, 'drain');
  }
}
