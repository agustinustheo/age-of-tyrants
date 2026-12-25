// The small picture of a saved battle: what was on the screen, or the map when nothing was.
import type { World } from '@tyrants/sim';
import { terrainImage } from '../hud/terrain.ts';
import { context } from '../page/dom.ts';
import type { View } from '../view/view.ts';
import { allComputers } from '../watch/names.ts';

const W = 320;
const H = 180;

function paper(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return [c, context(c)];
}
const asText = (c: HTMLCanvasElement): string => c.toDataURL('image/jpeg', 0.72);

/** The middle of what the player sees. */
export function screenPicture(v: View): string {
  if (v.r.getContext().isContextLost()) {
    return '';
  }
  v.r.render(v.scene, v.cam); // the browser only lends the picture until the end of the frame
  const from = v.r.domElement;
  const k = Math.min(from.width / W, from.height / H);
  const [c, x] = paper();
  x.imageSmoothingQuality = 'high';
  x.drawImage(from, (from.width - W * k) / 2, (from.height - H * k) / 2, W * k, H * k, 0, 0, W, H);
  return asText(c);
}

/** The part of the map that the player has seen, with the towns on it. */
export function mapPicture(w: World, me = 1): string {
  const { N } = w;
  const { exp } = w.players[me];
  const all = allComputers(w.cfg);
  const land = context(terrainImage(w.map));
  // how far the known land goes to each side, on the picture's own axes
  let [left, right, top, bottom] = [N, -N, 2 * N, 0];
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const z = (i / N) | 0;
    if (all || exp[i]) {
      left = Math.min(left, x - z);
      right = Math.max(right, x - z);
      top = Math.min(top, x + z);
      bottom = Math.max(bottom, x + z);
    } else {
      land.clearRect(x, z, 1, 1);
    }
  }
  const [c, x] = paper();
  x.fillStyle = '#0c0a09';
  x.fillRect(0, 0, W, H);
  if (right < left) {
    return asText(c);
  }
  const k = Math.min(W / (right - left + 6), (H * 2) / (bottom - top + 6), 8);
  x.setTransform(
    k,
    k / 2,
    -k,
    k / 2,
    W / 2 - ((left + right) / 2) * k,
    H / 2 - ((top + bottom + 2) / 4) * k,
  );
  x.drawImage(land.canvas, 0, 0);
  for (const b of w.blds) {
    if (all || b.owner === me || (b.known ?? 0) & (1 << me)) {
      x.fillStyle = w.players[b.owner].color;
      x.fillRect(b.tx, b.tz, b.w, b.d);
    }
  }
  return asText(c);
}
