// Stages a scene: sheet.html#map,scene,zoom,faction. Scenes: army, town, and start, which is a real battle.
import type { BuildingId, FactionId, MapId, UnitId } from '@tyrants/sim';
import { BUILDINGS, FACTIONS, UNITS, World } from '@tyrants/sim';
import { View } from '../src/view/view.ts';
import { canvas, ready, words } from './stage.ts';

const [map = 'plains', scene = 'army', zoom = '1', faction = 'iron'] = words('plains');
const v = new View(canvas);
const w = new World({
  map: map as MapId,
  size: 96,
  seed: 1234,
  players: [
    {
      name: 'a',
      faction: faction as FactionId,
      color: FACTIONS[faction as FactionId].color,
      ai: null,
    },
    { name: 'b', faction: 'sapphire', color: '#2c5fd0', ai: null },
  ],
});
v.start(w, 1);
v.zoom = Number(zoom);
v.reveal = scene !== 'start';

/** Takes everything away around a spot. */
function clear(x: number, z: number, r: number): void {
  const near = (e: { x: number; z: number }) => Math.abs(e.x - x) < r && Math.abs(e.z - z) < r;
  for (const e of w.ress.filter(near)) {
    w.removeRes(e);
  }
  for (const u of w.units.filter(near)) {
    u.dead = true;
  }
  w.units = w.units.filter((u) => !u.dead);
}

/** One of every unit, in turn for each player. */
function army(): void {
  const X = 48;
  const Z = 48;
  v.tx = X;
  v.tz = Z;
  clear(X, Z, 20);
  (Object.keys(UNITS) as UnitId[]).forEach((t, i) => {
    const q = ((i % 7) - 3) * 4.4;
    const r = (((i / 7) | 0) - 2) * 5;
    const u = w.addUnit(t, 1 + (i % 2), X + (q + r) * 0.707, Z + (r - q) * 0.707);
    u.dir = [0.3, 0.8, 1.6, 0][i % 4];
    u.stance = 'passive';
    if (i % 3 === 1) {
      u.sw = 0.3;
    }
  });
}

/** One of every building, and one that is half built. */
function town(): void {
  const s = w.map.starts[0];
  clear(s.x, s.z, 22);
  v.tx = s.x + 1;
  v.tz = s.z + 3;
  (Object.keys(BUILDINGS) as BuildingId[])
    .filter((t) => t !== 'tc' && t !== 'dock')
    .forEach((t, i) => {
      const row = (i / 6) | 0;
      w.addBuilding(t, 1, s.x - 13 + (i % 6) * 5, s.z - 11 + row * 5 + (row > 1 ? 3 : 0), true);
    });
  w.addBuilding('barracks', 2, s.x + 12, s.z + 12, false).prog = 0.5;
}

if (scene === 'army') {
  army();
} else if (scene === 'town') {
  town();
}
w.look(w.players[1]);
w.hash();
let n = 0;

const loop = () => {
  if (scene === 'start') {
    w.step();
  }
  v.frame(1, 0.033, { sel: new Set(w.units.slice(0, 4).map((u) => u.id)) });
  ready(++n);
  if (n < 400) {
    requestAnimationFrame(loop);
  }
};

try {
  loop();
} catch (e) {
  document.title = `ERR ${e instanceof Error ? e.message : e}`;
  console.error(e);
}
