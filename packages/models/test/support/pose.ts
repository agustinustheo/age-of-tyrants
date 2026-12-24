// Poses a model with the shader's own animation code, read as JavaScript.
import type { ModelGeometry } from '../../src/index.ts';
import { VERT_HEAD } from '../../src/index.ts';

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

type Move = [turn: number[] | null, shift: number[] | null];
const anim = new Function(
  'k',
  'w',
  'ph',
  'mv',
  'at',
  't',
  `${M3} let R=null,tr=null; ${lines} return [R,tr];`,
) as (k: number, w: number, ph: number, mv: number, at: number, t: number) => Move;

const PH = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
for (const k of PH) {
  const [R, tr] = anim(k, 1, 1, 1, 0.4, 1);
  if ((!R && !tr) || [...(R || []), ...(tr || [])].some((v) => !Number.isFinite(v))) {
    throw Error('cannot read animation channel ' + k);
  }
}

/** Vertex positions as the shader leaves them; other hand tools drop out of sight. */
export function pose(
  g: ModelGeometry,
  ph: number,
  mv: number,
  at: number,
  vr: number,
): Float64Array {
  const { position, aA, aB, aX, aV } = g.attributes;
  const P = new Float64Array(position.array);
  const memo: Record<string, Move> = {};
  const t = 1;
  for (let i = 0; i < position.count; i++) {
    if (aV.getX(i) > 0.5 && aV.getX(i) !== vr) {
      P[i * 3 + 1] = -50;
      continue;
    }
    for (const [pv, w] of [
      [aA, aX.getX(i)],
      [aB, aX.getY(i)],
    ] as const) {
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
