// Pre-renders the 3D models into isometric sprite sheets, the way late-90s RTS art was made.
// Alpha of a sheet: 0 empty, .25 ground shadow, .5 to 1 body (1 - .5 * team colour amount).
import type { ModelGeometry } from '@tyrants/models';
import { Batch, U as UNI } from '@tyrants/models';
import * as THREE from 'three';
import { PPU, RIGHT, UP } from '../projection.ts';
import type { BakeOptions, Box, Frame, Packed } from './pack.ts';
import { fitsTex, measure, pack } from './pack.ts';
import type { Studio } from './studio.ts';
import { theStudio } from './studio.ts';

export interface Sheet {
  rt: THREE.WebGLRenderTarget;
  tex: THREE.Texture;
  /** Rectangles and anchors, two rows of `n` texels. */
  tab: THREE.DataTexture;
  places: Float32Array;
  W: number;
  H: number;
  /** Frames in it. */
  n: number;
  /** Its pixels for each pixel of a sheet at the normal size. */
  scale: number;
  /** The same sheet at a half and a quarter of the size, once somebody has zoomed out. */
  small: THREE.WebGLRenderTarget[];
  /** Outlines of the frames someone has pointed at, one byte for each pixel. */
  solid: Record<number, Uint8Array>;
}

/** A second model is only drawn in frames with "extra". Returns null if it exceeds the GPU limit. */
export function tryBake(
  geos: ModelGeometry[],
  frames: Frame[],
  o: BakeOptions = {},
  maxHeight?: number,
): Sheet | null {
  const S = theStudio();
  const box = measure(geos, frames, o);
  const packed = pack(frames, box, Math.min(4096, S.maxTex >> 1));
  if (!fitsTex(packed, S.maxTex) || (maxHeight !== undefined && packed.H > maxHeight)) {
    return null;
  }
  return renderSheet(S, geos, frames, o, box, packed);
}

/** A second model is only drawn in frames with "extra". */
export function bake(geos: ModelGeometry[], frames: Frame[], o: BakeOptions = {}): Sheet {
  const S = theStudio();
  const box = measure(geos, frames, o);
  const packed = pack(frames, box, Math.min(4096, S.maxTex >> 1));
  return renderSheet(S, geos, frames, o, box, packed);
}

function renderSheet(
  S: Studio,
  geos: ModelGeometry[],
  frames: Frame[],
  o: BakeOptions,
  box: Box[],
  { W, H, rows, tab }: Packed,
): Sheet {
  const { renderer: R, sc, cam, big } = S;
  const n = frames.length;
  const scale = o.scale ?? 1;
  const ppu = PPU * scale;
  const tt = new THREE.DataTexture(tab, n, 2, THREE.RGBAFormat, THREE.FloatType);
  tt.needsUpdate = true;
  const at = new THREE.WebGLRenderTarget(W, H, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
  const mh = rows[0].h;
  big.setSize(W * 2, mh * 2);
  const keep = {
    target: R.getRenderTarget(),
    autoClear: R.autoClear,
    alpha: R.getClearAlpha(),
    clear: R.getClearColor(new THREE.Color()),
    time: UNI.uTime.value,
    shadows: R.shadowMap.enabled,
  };
  R.shadowMap.enabled = false;
  UNI.uTime.value = 0;
  R.setClearColor(0, 0);
  R.autoClear = false;
  cam.right = W / ppu;
  cam.top = mh / ppu;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const bs = geos.map(
    (g) => new Batch(g, S.mat, S.dep, sc, Math.max(...rows.map((r) => r.L.length)), false),
  );
  for (const r of rows) {
    bs.forEach((b, gi) => {
      b.begin();
      for (const [i, x] of r.L) {
        const f = frames[i];
        if (gi && !f.extra) {
          continue;
        }
        const e = gi ? { ...f, ...f.extra } : f;
        const X = (x + box[i].ax) / ppu;
        const Y = box[i].ay / ppu;
        b.add(
          RIGHT[0] * X + UP[0] * Y,
          RIGHT[1] * X + UP[1] * Y + (f.y || 0),
          RIGHT[2] * X + UP[2] * Y,
          e.yaw || 0,
          e.s || 1,
          e.phase || 0,
          e.move || 0,
          e.atk || 0,
          e.vr || 0,
          [1, 1, 1],
          e.clip ?? 1e3,
          e.time || 0,
          0,
          e.roll || 0,
          e.pitch || 0,
          e.sy || 1,
        );
      }
      b.end();
    });
    R.setRenderTarget(big);
    R.clear();
    if (o.shadow !== false) {
      for (const b of bs) {
        b.mesh.material = S.sh;
      }
      R.render(sc, cam);
      for (const b of bs) {
        b.mesh.material = S.mat;
      }
    }
    R.render(sc, cam);
    at.viewport.set(0, r.y, W, r.h);
    at.scissor.set(0, r.y, W, r.h);
    at.scissorTest = true;
    S.blit.uniforms.o.value = r.y;
    S.blit.uniforms.leaf.value = o.leaf ? scale : 0;
    R.setRenderTarget(at);
    R.render(S.qs, S.qc);
  }
  for (const b of bs) {
    b.dispose();
  }
  for (const g of geos) {
    const k = g.userData.skin;
    if (k) {
      k.tx.dispose();
      if (UNI.uSkin.value === k.tx) {
        UNI.uSkin.value = null;
      }
    }
  }
  R.autoClear = keep.autoClear;
  R.setRenderTarget(keep.target);
  R.setClearColor(keep.clear, keep.alpha);
  UNI.uTime.value = keep.time;
  R.shadowMap.enabled = keep.shadows;
  big.setSize(16, 16);
  return { rt: at, tex: at.texture, tab: tt, places: tab, W, H, n, scale, small: [], solid: {} };
}
