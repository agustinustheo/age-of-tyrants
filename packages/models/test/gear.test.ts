// Does anything people carry or wear pass through a body as they move? Poses every model with the shader's own
// animation code and counts the edges of one part that cut the surface of another. node test/gear.mjs [type ...] [-v]
// Also checks that people are one size everywhere: on foot, in a saddle and on a deck.
import { VERT_HEAD } from '../js/geo.js';
import { unitGeo, UNIT_MODELS } from '../js/models.js';

const argv = process.argv.slice(2);
const loud = argv.includes('-v');
const only = argv.filter((a) => a !== '-v');

// ---- the anim() function of the vertex shader as JavaScript
const src = VERT_HEAD.slice(
  VERT_HEAD.indexOf('int k=int(pv.w+.5)'),
  VERT_HEAD.indexOf('p=R*q+pv.xyz+tr'),
)
  .replace(/\/\/.*$/gm, '')
  .replace('int k=int(pv.w+.5); if(k==0) return;', '')
  .replace(/vec3 q=p-pv.xyz;|mat3 R=mat3\(1\.\);|vec3 tr=vec3\(0\.\);/g, '')
  .replace('float ph=iA.x, mv=iA.y, at=iA.z, t=uTime+iE.x,', 'let')
  .replace('float swing', 'let swing');

const lines = src.replace(/R=(r[XYZ][^;]*\))\*(r[XYZ]\([^;]*);/g, 'R=mul($1,$2);');
const M3 =
  'const {sin,cos,abs,max,min}=Math,clamp=(x,a,b)=>min(b,max(a,x)),smoothstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)},vec3=(...a)=>a,rX=a=>[1,0,0,0,cos(a),-sin(a),0,sin(a),cos(a)],rY=a=>[cos(a),0,sin(a),0,1,0,-sin(a),0,cos(a)],rZ=a=>[cos(a),-sin(a),0,sin(a),cos(a),0,0,0,1],mul=(A,B)=>A.map((_,i)=>{const r=i/3|0,c=i%3;return A[r*3]*B[c]+A[r*3+1]*B[c+3]+A[r*3+2]*B[c+6]});';

const anim = new Function(
  'k',
  'w',
  'ph',
  'mv',
  'at',
  't',
  `${M3} let R=null,tr=null; ${lines} return [R,tr];`,
);

const PH = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
for (const k of PH) {
  const [R, tr] = anim(k, 1, 1, 1, 0.4, 1);
  if ((!R && !tr) || [...(R || []), ...(tr || [])].some((v) => !Number.isFinite(v))) {
    throw Error('cannot read animation channel ' + k);
  }
}

function pose(g, ph, mv, at, vr) {
  // vertex positions as the shader leaves them; other hand tools drop out of sight
  const { position, aA, aB, aX, aV } = g.attributes;
  const P = new Float64Array(position.array);
  const memo = {};
  const t = 1;
  for (let i = 0; i < position.count; i++) {
    if (aV.getX(i) > 0.5 && aV.getX(i) !== vr) {
      P[i * 3 + 1] = -50;
      continue;
    }
    for (const [pv, w] of [
      [aA, aX.getX(i)],
      [aB, aX.getY(i)],
    ]) {
      const k = Math.round(pv.getW(i));
      if (!k) {
        continue;
      }
      const [R, tr] = (memo[k + '|' + w] ||= anim(k, w, ph, mv, at, t));
      const q = [P[i * 3] - pv.getX(i), P[i * 3 + 1] - pv.getY(i), P[i * 3 + 2] - pv.getZ(i)];
      for (let c = 0; c < 3; c++) {
        P[i * 3 + c] =
          (R ? R[c * 3] * q[0] + R[c * 3 + 1] * q[1] + R[c * 3 + 2] * q[2] : q[c]) +
          pv.array[i * 4 + c] +
          (tr ? tr[c] : 0);
      }
    }
    P[i * 3 + 1] += Math.abs(Math.sin(ph)) * aV.getY(i) * mv;
  }
  return P;
}

// edges of triangle set A that cross triangles of set B, found through a grid of cells
function crossings(P, I, A, B) {
  const S = 0.06;
  const grid = new Map();
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  const box = (L) =>
    [0, 1, 2].map((c) => [
      Math.floor(Math.min(...L.map((i) => P[i * 3 + c])) / S),
      Math.floor(Math.max(...L.map((i) => P[i * 3 + c])) / S),
    ]);
  const cells = (b, f) => {
    for (let x = b[0][0]; x <= b[0][1]; x++) {
      for (let y = b[1][0]; y <= b[1][1]; y++) {
        for (let z = b[2][0]; z <= b[2][1]; z++) {
          f(key(x, y, z));
        }
      }
    }
  };
  const lim = [0, 1, 2].map(() => [1e9, -1e9]);
  for (const f of A) {
    for (let e = 0; e < 3; e++) {
      for (let c = 0; c < 3; c++) {
        const v = P[I[f * 3 + e] * 3 + c];
        lim[c][0] = Math.min(lim[c][0], v);
        lim[c][1] = Math.max(lim[c][1], v);
      }
    }
  }
  for (const f of B) {
    const T = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]];
    const b = box(T);
    if (b.some(([lo, hi], c) => hi * S + S < lim[c][0] || lo * S > lim[c][1])) {
      continue;
    }
    cells(b, (k) => {
      let L = grid.get(k);
      if (!L) {
        grid.set(k, (L = []));
      }
      L.push(f);
    });
  }
  let n = 0;
  const at = [0, 0, 0];
  for (const f of A) {
    let hit = 0;
    for (let e = 0; e < 3 && !hit; e++) {
      const a = I[f * 3 + e];
      const b = I[f * 3 + ((e + 1) % 3)];
      const seen = new Set();
      const o = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
      const d = [P[b * 3] - o[0], P[b * 3 + 1] - o[1], P[b * 3 + 2] - o[2]];
      if (o[1] < -40) {
        break;
      }
      cells(box([a, b]), (k) => {
        for (const h of grid.get(k) || []) {
          if (seen.has(h)) {
            continue;
          }
          seen.add(h);
          const [i, j, l] = [I[h * 3] * 3, I[h * 3 + 1] * 3, I[h * 3 + 2] * 3];
          const u = [P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]];
          const v = [P[l] - P[i], P[l + 1] - P[i + 1], P[l + 2] - P[i + 2]];
          const p = [
            d[1] * v[2] - d[2] * v[1],
            d[2] * v[0] - d[0] * v[2],
            d[0] * v[1] - d[1] * v[0],
          ];
          const D = u[0] * p[0] + u[1] * p[1] + u[2] * p[2];
          if (Math.abs(D) < 1e-12) {
            continue;
          }
          const s = [o[0] - P[i], o[1] - P[i + 1], o[2] - P[i + 2]];
          const U = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / D;
          if (U < 0 || U > 1) {
            continue;
          }
          const q = [
            s[1] * u[2] - s[2] * u[1],
            s[2] * u[0] - s[0] * u[2],
            s[0] * u[1] - s[1] * u[0],
          ];
          const V = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / D;
          if (V < 0 || U + V > 1) {
            continue;
          }
          const t = (v[0] * q[0] + v[1] * q[1] + v[2] * q[2]) / D;
          if (t > 0 && t < 1) {
            hit = 1;
            if (!n) {
              for (let c = 0; c < 3; c++) {
                at[c] = o[c] + d[c] * t;
              }
            }
          }
        }
      });
    }
    n += hit;
  }
  return [n, at];
}

// what must stay clear of what
const PAIRS = [
  ['gear', 'leg'],
  ['gear', 'trunk'],
  ['gear', 'skirt'],
  ['gear', 'head'],
  ['gear', 'arm'],
  ['gear', 'cape'],
  ['gear', 'shield'],
  ['gear', 'pack'],
  ['gear', ''],
  ['shield', 'leg'],
  ['shield', 'trunk'],
  ['shield', 'skirt'],
  ['shield', 'head'],
  ['shield', 'arm'],
  ['shield', 'hand'],
  ['shield', ''],
  ['cape', 'leg'],
  ['cape', 'skirt'],
  ['cape', ''],
  ['cloth', 'skin'],
  ['leg', 'skirt'],
  ['head', ''],
  ['arm', ''],
  ['gear', 'seat'],
  ['shield', 'seat'],
  ['cape', 'seat'],
]; // a rider's tunic lies over the thighs, so seat and skirt may touch

// TRUNK: how far a trunk reaches from its middle
const BEAST = ['', 'skin', 'cloth']; // the animal or ship itself
let bad = 0;
const TRUNK = 0.2117;
const small = [];
for (const t of only.length ? only : UNIT_MODELS) {
  const g = unitGeo(t);
  const I = g.index.array;
  const marks = [['', 0], ...(g.userData.marks || [])];
  const parts = {};
  const people = [];
  let m = 0;
  const cnt = {};
  // each person aboard is judged alone, and against the animal or ship
  let who = 0;
  const owner = marks.map(
    ([n], i) => (n === 'leg' || n === 'seat' ? ++who : 0, BEAST.includes(n) ? '' : who),
  );
  for (let f = 0; f < I.length / 3; f++) {
    while (m + 1 < marks.length && I[f * 3] >= marks[m + 1][1]) {
      m++;
    }
    while (m > 0 && I[f * 3] < marks[m][1]) {
      m--;
    }
    (parts[owner[m] + marks[m][0]] ||= []).push(f);
    if (BEAST.includes(marks[m][0])) {
      (parts.beast ||= []).push(f);
    }
  }
  const P0 = g.attributes.position.array;
  const far = (L) => {
    const V = L.flatMap((f) => [0, 1, 2].map((e) => I[f * 3 + e] * 3));
    const c = [0, 1, 2].map((k) => V.reduce((t, i) => t + P0[i + k], 0) / V.length);
    return Math.max(...V.map((i) => Math.hypot(P0[i] - c[0], P0[i + 1] - c[1], P0[i + 2] - c[2])));
  };
  for (let w = 1; w <= who; w++) {
    people.push(far(parts[w + 'trunk']));
  }
  const F = [['stand', 0, 0, 0]];
  for (let i = 0; i < 8; i++) {
    F.push(['walk' + i, (i / 8) * 6.2832, 1, 0]);
  }
  for (let i = 0; i < 6; i++) {
    F.push(['hit' + i, 0, 0, (i + 0.5) / 6]);
  }
  for (const vr of t === 'villager' ? [1, 2, 3, 4, 5] : [0]) {
    for (const [name, ph, mv, at] of F) {
      const P = pose(g, ph, mv, at, vr);
      for (let w = 1; w <= Math.max(1, who); w++) {
        for (const [a, b] of PAIRS) {
          const A = parts[a === 'cloth' ? a : w + a];
          const B = parts[b === 'skin' ? b : b ? w + b : 'beast'];
          if (!A || !B) {
            continue;
          }
          const [n, p] = crossings(P, I, A, B);
          if (n) {
            const c = (cnt[a + ' > ' + (b || 'mount')] ||= { n: 0, f: [], p: 0 });
            if (n > c.n) {
              c.n = n;
              c.p = p.map((v) => v.toFixed(2)).join(' ');
            }
            c.f.push(name + (vr || ''));
          }
        }
      }
    }
  }
  const L = Object.entries(cnt);
  if (L.length) {
    bad += L.length;
    console.log(
      t.padEnd(14),
      L.map(
        ([k, c]) =>
          `${k}: ${c.n} at ${c.p}${loud ? ' [' + c.f.join(' ') + ']' : ' in ' + c.f.length + ' frames'}`,
      ).join('\n               '),
    );
  }
  for (const h of people) {
    if (t !== 'skeleton' && Math.abs(h / TRUNK - 1) > 0.02) {
      small.push(`${t} ${(h / TRUNK).toFixed(2)}`);
    }
  }
}
if (small.length) {
  console.log('people not life size:', [...new Set(small)].join(', '));
}
console.log(
  bad || small.length
    ? bad + ' overlaps'
    : 'nothing passes through anything, everyone is the same size',
);
process.exit(bad || small.length ? 1 : 0);
