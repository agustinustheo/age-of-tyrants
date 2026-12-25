// The small map beside the choices for a battle, with a mark where each player starts.
import type { GameMap, MapId, MapSizeId } from '@tyrants/sim';
import { generateMap, landFor } from '@tyrants/sim';
import { terrainImage } from '../hud/terrain.ts';
import { context } from '../page/dom.ts';

/** The last map and its picture: a choice of banner or level does not change them, and a large map takes a while. */
let last: { of: string; map: GameMap; picture: HTMLCanvasElement } | null = null;

function layOut(map: MapId, size: MapSizeId, players: number, seed: number) {
  const of = [map, size, players, seed].join();
  if (last?.of !== of) {
    const { size: N, land } = landFor(size, players - 1);
    const made = generateMap(map, N, players, seed, land);
    last = { of, map: made, picture: terrainImage(made) };
  }
  return last;
}

export function drawPreview(
  canvas: HTMLCanvasElement,
  map: MapId,
  size: MapSizeId,
  players: number,
  seed: number,
  /** Of the players in turn. White for the rest. */
  colors: readonly string[],
): void {
  const x = context(canvas);
  const { map: m, picture } = layOut(map, size, players, seed);
  const { N } = m;
  x.setTransform(300 / N, 150 / N, -300 / N, 150 / N, 300, 0);
  x.drawImage(picture, 0, 0);
  /** Half a mark in tiles. It stays as large in the picture on the largest maps. */
  const half = 3 * Math.max(1, N / 110);
  const inner = half * 0.73;
  m.starts.forEach((s, i) => {
    x.fillStyle = '#000';
    x.fillRect(s.x - half, s.z - half, half * 2, half * 2);
    x.fillStyle = colors[i] || '#fff';
    x.fillRect(s.x - inner, s.z - inner, inner * 2, inner * 2);
  });
}
