// How a normal person fares against a computer:
//   pnpm person [level] [map] [seed] [minutes] [size] [tools]
// tools: 'tools' for villagers who work by themselves and repeat training, 'only' for nothing but those and houses.
import type { DifficultyId, MapId, MapSizeId } from '../src/index.ts';
import { landFor, UNITS, World } from '../src/index.ts';
import { Person } from './support/person.ts';

const [ai = 'normal', map = 'plains', seed = '11', minutes = '30', size = 'standard', tools = ''] =
  process.argv.slice(2);
const w = new World({
  map: map as MapId,
  ...landFor(size as MapSizeId, 1),
  seed: Number(seed),
  popCap: 150,
  players: [
    { name: 'Ana', faction: 'iron', color: '#fff', ai: null },
    { name: 'Bo', faction: 'emerald', color: '#fff', ai: ai as DifficultyId },
  ],
});
const person = new Person(1, {
  seed: Number(seed),
  tools: tools === 'only' ? tools : tools === 'tools',
});
const ages = ['', ''];
/** Seconds villagers stood about, and seconds they lived. */
let idle = 0;
let alive = 0;
const rows: string[] = [];
const row = () => {
  const [a, b] = w.players.slice(1).map((p) => {
    const us = w.units.filter((u) => u.owner === p.id && UNITS[u.type].cat !== 'animal');
    const v = us.filter((u) => u.type === 'villager').length;
    const { f, w: wood, g, s } = p.res;
    return `age${p.age} v${v} army${us.length - v} got${Math.round(p.stat.gathered)} f${f | 0} w${wood | 0} g${g | 0} s${s | 0} pop${p.pop}/${p.cap}`;
  });
  rows.push(
    `${String(Math.round(w.time / 60)).padStart(2)}m ${a} idle${Math.round((idle / alive) * 100)}% orders${person.orders}  |  ${b}`,
  );
};
for (let i = 1; i <= Number(minutes) * 1200 && !w.over; i++) {
  person.play(w);
  w.step();
  for (const e of w.ev) {
    if (e.t === 'age') {
      ages[e.p - 1] += ` ${(w.time / 60).toFixed(1)}`;
    }
  }
  w.ev.length = 0;
  if (i % 20 === 0) {
    const V = w.units.filter((u) => u.owner === 1 && u.type === 'villager');
    alive += V.length;
    idle += V.filter((u) => !u.ord && !u.inside).length;
  }
  if (i % 6000 === 0) {
    row();
  }
}
if (w.over) {
  row();
}
console.log(
  `${ai} ${map} ${seed} ${size} ${tools}: ${w.over ? `${w.over.team === 1 ? 'the person' : 'the computer'} wins` : 'undecided'}; ages ${ages.join(' /')}\n${rows.join('\n')}`,
);
