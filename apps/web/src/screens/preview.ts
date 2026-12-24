// The small map beside the choices for a battle, with a mark where each player starts.
import type { MapId } from '@tyrants/sim';
import { generateMap, MAP_SIZE, opponents } from '@tyrants/sim';
import { terrainImage } from '../hud/terrain.ts';
import { context } from '../page/dom.ts';

export function drawPreview(
  canvas: HTMLCanvasElement,
  map: MapId,
  players: number,
  seed: number,
  /** Of the players in turn. White for the rest. */
  colors: readonly string[],
): void {
  const x = context(canvas);
  const N = MAP_SIZE[opponents(players - 1)];
  const m = generateMap(map, N, players, seed);
  x.setTransform(300 / N, 150 / N, -300 / N, 150 / N, 300, 0);
  x.drawImage(terrainImage(m), 0, 0);
  m.starts.forEach((s, i) => {
    x.fillStyle = '#000';
    x.fillRect(s.x - 3, s.z - 3, 6, 6);
    x.fillStyle = colors[i] || '#fff';
    x.fillRect(s.x - 2.2, s.z - 2.2, 4.4, 4.4);
  });
}
