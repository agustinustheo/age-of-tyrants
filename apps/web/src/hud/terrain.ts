// A small picture of a map, one pixel for each tile. The minimap and the screens before a battle use it.
import type { Biome, GameMap } from '@tyrants/sim';
import { MAPS, TER } from '@tyrants/sim';
import { context } from '../page/dom.ts';

/** Colours of the ground by TER: grass, dirt, sand, shallows, water, forest. */
const GROUND: Record<Biome, readonly string[]> = {
  steppe: ['#7e8a42', '#94713f', '#c4a468', '#5d9aa0', '#255d7c', '#3f5a28'],
  forest: ['#5b8037', '#84683f', '#bfa470', '#4f97a3', '#205577', '#2d4a22'],
  desert: ['#cfa865', '#b98a4d', '#dcc188', '#63b0ae', '#22688a', '#6b7a35'],
  snow: ['#d3dde4', '#a19c92', '#b9bdba', '#8bb6c8', '#2b5876', '#3f5c56'],
};

export function terrainImage(m: GameMap): HTMLCanvasElement {
  const N = m.N;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = context(c);
  const d = x.createImageData(N, N);
  const colors = GROUND[MAPS[m.kind].biome].map((s) =>
    [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)),
  );
  const trees = new Set(
    m.things.filter((t) => t.t === 'tree').map((t) => (t.z | 0) * N + (t.x | 0)),
  );
  for (let i = 0; i < N * N; i++) {
    const q = colors[trees.has(i) ? TER.FOREST : m.ter[i]];
    const k = 0.93 + Math.random() * 0.14;
    d.data.set([q[0] * k, q[1] * k, q[2] * k, 255], i * 4);
  }
  x.putImageData(d, 0, 0);
  return c;
}
