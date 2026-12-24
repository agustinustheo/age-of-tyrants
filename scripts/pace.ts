// AI growth over time: node test/pace.mjs [difficulty] [map] [seed]
import { World } from '../js/sim.js';

const [, , ai = 'hard', map = 'plains', seed = 11] = process.argv;
const F = ['iron', 'emerald'];
const w = new World({
  map,
  size: 88,
  seed: +seed,
  players: F.map((f, i) => ({ name: f, faction: f, color: '#fff', ai })),
});
const rows = [];
for (let m = 1; m <= 25 && !w.over; m++) {
  for (let i = 0; i < 1200 && !w.over; i++) {
    w.step();
    w.ev.length = 0;
  }
  if (m % 3 === 1 || w.over) {
    rows.push(
      `${String(m).padStart(2)}m ` +
        w.players
          .slice(1)
          .map((p) => {
            const v = w.units.filter((u) => u.owner === p.id && u.type === 'villager');
            const idle = v.filter((u) => !u.ord && !u.inside).length;
            return `age${p.age} v${v.length}(${idle} idle) army${w.units.filter((u) => u.owner === p.id).length - v.length} f${p.res.f | 0} w${p.res.w | 0} g${p.res.g | 0} pop${p.pop}/${p.cap}`;
          })
          .join('  |  '),
    );
  }
}
console.log(
  `${ai} ${map} ${seed}${w.over ? ' winner team ' + w.over.team : ''}\n` + rows.join('\n'),
);
