// Headless AI matches: node test/sim.mjs [minutes] [maps...]
import { World } from '../js/sim.js';
import { FACTIONS, MAPS } from '../js/data.js';

const mins = +(process.argv[2] || 25);
const maps = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(MAPS);
const F = Object.keys(FACTIONS);
let bad = 0;
for (const [k, map] of maps.entries()) {
  const players = [0, 1, 2].slice(0, k % 2 ? 3 : 2).map((i) => ({
    name: 'P' + i,
    faction: F[(k * 3 + i * 2 + 1) % 8],
    color: '#fff',
    ai: i ? 'hard' : 'normal',
  }));
  const w = new World({ map, size: 96, seed: 1000 + k * 77, players });
  const t0 = Date.now();
  let worst = 0;
  const ages = {};
  const types = {};
  for (let i = 0; i < mins * 60 * 20 && !w.over; i++) {
    const a = performance.now();
    w.step();
    worst = Math.max(worst, performance.now() - a);
    for (const e of w.ev) {
      if (e.t === 'age') {
        ages[e.p + ':' + e.id] = Math.round(w.time);
      }
      if (e.t === 'trained') {
        types[e.type] = (types[e.type] || 0) + 1;
      }
      if (e.t === 'defeat') {
        console.log('  defeat', e.p, Math.round(w.time));
      }
    }
    w.ev.length = 0;
    for (const u of w.units) {
      if (!Number.isFinite(u.x + u.z + u.hp)) {
        bad++;
        console.log('NaN', u);
        process.exit(1);
      }
    }
  }
  console.log(
    map,
    `t=${(w.time / 60).toFixed(1)}min`,
    `cpu ${Date.now() - t0}ms, worst tick ${worst.toFixed(1)}ms`,
    'over:',
    w.over && JSON.stringify(w.over),
  );
  console.log('  ages', JSON.stringify(ages));
  console.log('  trained', JSON.stringify(types));
  for (const p of w.players.slice(1)) {
    const o = {};
    w.units
      .filter((u) => u.owner === p.id && u.type === 'villager')
      .forEach((u) => {
        const q = u.ord ? u.ord.t + (u.ord.res ? ':' + u.ord.res : '') : 'IDLE';
        o[q] = (o[q] || 0) + 1;
      });
    console.log(
      '  ',
      p.faction,
      p.aiLevel,
      'age',
      p.age,
      'pop',
      p.pop + '/' + p.cap,
      Object.entries(p.res)
        .map((a) => a[0] + Math.round(a[1]))
        .join(' '),
      JSON.stringify(p.stat),
      'vil',
      JSON.stringify(o),
      p.ai && 'wave ' + p.ai.wave + ' reach ' + p.ai.reach,
    );
  }
  const s = JSON.parse(JSON.stringify(w.save()));
  const v = new World(s.cfg, s);
  for (let i = 0; i < 200; i++) {
    v.step();
  }
  console.log(
    '  save',
    ((JSON.stringify(s).length / 1024) | 0) + 'KB, reload ok, units',
    v.units.length,
  );
}
