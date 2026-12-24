// How fast computer players grow: pnpm pace [difficulty] [map] [seed] [size]
import type { DifficultyId, FactionId, MapId, MapSizeId, Player } from '@tyrants/sim';
import { landFor, World } from '@tyrants/sim';

const [ai = 'hard', map = 'plains', seed = '11', size = 'standard'] = process.argv.slice(2);
const FACTIONS: FactionId[] = ['iron', 'emerald'];
const MINUTES = 25;
const w = new World({
  map: map as MapId,
  ...landFor(size as MapSizeId, 1),
  seed: Number(seed),
  players: FACTIONS.map((f) => ({ name: f, faction: f, color: '#fff', ai: ai as DifficultyId })),
});

function report(p: Player): string {
  const units = w.units.filter((u) => u.owner === p.id);
  const villagers = units.filter((u) => u.type === 'villager');
  const idle = villagers.filter((u) => !u.ord && !u.inside).length;
  const { f, w: wood, g } = p.res;
  return `age${p.age} v${villagers.length}(${idle} idle) army${units.length - villagers.length} f${f | 0} w${wood | 0} g${g | 0} pop${p.pop}/${p.cap}`;
}

const rows: string[] = [];
for (let m = 1; m <= MINUTES && !w.over; m++) {
  for (let i = 0; i < 1200 && !w.over; i++) {
    w.step();
    w.ev.length = 0;
  }
  if (m % 3 === 1 || w.over) {
    rows.push(`${String(m).padStart(2)}m ${w.players.slice(1).map(report).join('  |  ')}`);
  }
}
const end = w.over ? ` winner team ${w.over.team}` : '';
console.log(`${ai} ${map} ${seed} ${size}${end}\n${rows.join('\n')}`);
