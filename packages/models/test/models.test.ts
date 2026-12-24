import { unitGeo, natureGeo, shotGeo, UNIT_MODELS, SHOTS, NATURES } from '../js/models.js';
import { UNITS } from '../js/data.js';
import { inverted } from './geo.mjs';

let n = 0;

const chk = (k, g) => {
  const p = g.attributes.position;
  const [t, b] = inverted(g);
  let nan = 0;
  for (const a in g.attributes) {
    for (const v of g.attributes[a].array) {
      if (!Number.isFinite(v)) {
        nan++;
      }
    }
  }
  n += t;
  const B = g.boundingBox;
  console.log(
    k.padEnd(14),
    'tris',
    String(g.index.count / 3).padStart(5),
    'inv',
    b,
    nan ? 'NaN ' + nan : '',
    'y',
    B.min.y.toFixed(2),
    B.max.y.toFixed(2),
    'z',
    B.min.z.toFixed(2),
    B.max.z.toFixed(2),
  );
};

for (const u in UNITS) {
  if (!UNIT_MODELS.includes(u)) {
    console.log('MISSING MODEL', u);
  }
}
for (const u of UNIT_MODELS) {
  chk(u, unitGeo(u));
}
for (const s of SHOTS) {
  chk(s, shotGeo(s));
}
for (const s of NATURES) {
  chk(s, natureGeo(s, 1));
}
console.log('total', n);
const { buildingGeo, BLD_MODELS, STYLES } = await import('../js/buildings.js');
const { BUILDINGS } = await import('../js/data.js');
for (const b in BUILDINGS) {
  if (!BLD_MODELS.includes(b)) {
    console.log('MISSING', b);
  }
}
let worst = 0;
for (const s in STYLES) {
  for (const b of BLD_MODELS) {
    const g = buildingGeo(b, s);
    const [t, i] = inverted(g);
    let nan = 0;
    for (const a in g.attributes) {
      for (const v of g.attributes[a].array) {
        if (!Number.isFinite(v)) {
          nan++;
        }
      }
    }
    if (i > 30 || nan) {
      console.log(s, b, t, 'inv', i, 'nan', nan);
    }
    worst = Math.max(worst, t);
  }
}
console.log('buildings ok, max tris', worst);
