// Organic sculpting. A creature is a set of bones and muscles (swept ellipsoids) blended into one
// implicit skin, which is meshed with surface nets. Every vertex gets a blended colour, occlusion
// and up to two animated joints, so knees, jaws and tails bend without seams.
// Sculpts are symmetric: describe the +x side only.
import { col, mix } from './geo.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RND = new Float32Array(4096); { let s = 1234567; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; RND[i] = s / 4294967296; } }
const hash = (x, y, z) => RND[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 7 & 4095];
export const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const a = hash(i, j, k), b = hash(i, j + 1, k), c = hash(i, j, k + 1), d = hash(i, j + 1, k + 1), e = a + (hash(i + 1, j, k) - a) * u, f = b + (hash(i + 1, j + 1, k) - b) * u, g = c + (hash(i + 1, j, k + 1) - c) * u, h = d + (hash(i + 1, j + 1, k + 1) - d) * u, m = e + (f - e) * v; return m + (g + (h - g) * v - m) * w; };
// Catmull-Rom through points of any dimension
export const spline = (P, k = 4) => { const out = [], n = P.length; for (let i = 0; i < n - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)]; for (let j = 0; j < k; j++) { const t = j / k; out.push(b.map((v, q) => { const w = .5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t); return q > 2 ? Math.max(.002, w) : w; })); } } out.push([...P[n - 1]]); return out; };

export class Sculpt {
  constructor(o = {}) { this.P = []; this.rigs = []; this.ch = 0; this.bob = o.bob ?? 0; this.sig = o.sig ?? .035; this.frame = null; this.def = {}; }
  // rig: joints for the +x side; the -x side is mirrored with the channel map
  rig(a, b, mirror = false) { this.rigs.push({ a, b, mirror }); return this.rigs.length - 1; }
  // local frame in the symmetry plane: positions become o + rotate(p, pitch) * s
  in(y, z, pitch, s, f) { const old = this.frame, c = Math.cos(pitch), q = Math.sin(pitch); this.frame = { y, z, c, q, s }; f(this); this.frame = old; return this; }
  w(p) { const f = this.frame; if (!f) return p; const [x, y, z] = p; return [x * f.s, f.y + (y * f.c - z * f.q) * f.s, f.z + (y * f.q + z * f.c) * f.s]; }
  // o: k blend radius, rig, wa/wb joint weights (number or [start,end]), c colour, tag, sq boxy, cut carve, rt end cap radius
  seg(a, b, r0, r1 = r0, o = {}) { this.ch++; this._seg(a, b, r0, r1, o); return this; }
  _seg(a, b, r0, r1, o) {
    o = { ...this.def, ...o }; a = this.w(a); b = this.w(b); const f = this.frame?.s || 1, R0 = (Array.isArray(r0) ? r0 : [r0, r0]).map(v => v * f), R1 = (Array.isArray(r1) ? r1 : [r1, r1]).map(v => v * f);
    let T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...T); if (L < 1e-5) { T = this.frame ? [0, -this.frame.q, this.frame.c] : [0, 0, 1]; L = 1e-5; } else T = T.map(v => v / L);
    const ref = Math.abs(T[0]) > .8 ? [0, 0, -1] : [1, 0, 0], d = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2]; let S = ref.map((v, i) => v - T[i] * d); const l = Math.hypot(...S); S = S.map(v => v / l); const Up = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]], two = v => v === undefined ? [0, 0] : Array.isArray(v) ? v : [v, v], wa = two(o.wa), wb = two(o.wb), rt = o.rt ? two(o.rt).map(v => v * f) : [Math.min(...R0), Math.min(...R1)], k = (o.k ?? .05) * (o.kabs ? 1 : f);
    this.P.push({ ax: a[0], ay: a[1], az: a[2], tx: T[0], ty: T[1], tz: T[2], sx: S[0], sy: S[1], sz: S[2], ux: Up[0], uy: Up[1], uz: Up[2], L, x0: R0[0], y0: R0[1], x1: R1[0], y1: R1[1], t0: rt[0], t1: rt[1], k, sq: o.sq ? 1 : 0, cut: o.cut ? 1 : 0, ch: this.ch, rig: o.rig ?? -1, wa0: wa[0], wa1: wa[1], wb0: wb[0], wb1: wb[1], c: o.c ? col(o.c) : null, tag: o.tag || 0, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, mz: (a[2] + b[2]) / 2, br: L / 2 + Math.max(...R0, ...R1, ...rt) + k });
  }
  ell(c, r, o = {}) { const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r]; return this.seg(c, c, [rx, ry], [rx, ry], { rt: rz, ...o }); }
  // tapering chain through [x,y,z,rx,ry] points, joint weights running along it
  chain(pts, o = {}) { o = { ...this.def, ...o }; const D = o.raw ? pts : spline(pts, o.n || 4), n = D.length - 1, wa = Array.isArray(o.wa) ? o.wa : [o.wa || 0, o.wa || 0], wb = Array.isArray(o.wb) ? o.wb : [o.wb || 0, o.wb || 0]; this.ch++; for (let i = 0; i < n; i++) { const p = D[i], q = D[i + 1], t = i / n, u = (i + 1) / n; this._seg(p.slice(0, 3), q.slice(0, 3), [p[3], p[4] ?? p[3]], [q[3], q[4] ?? q[3]], { ...o, wa: [lerp(...wa, t), lerp(...wa, u)], wb: [lerp(...wb, t), lerp(...wb, u)] }); } return this; }

  // distance to one part
  d1(p, x, y, z) {
    const vx = x - p.ax, vy = y - p.ay, vz = z - p.az, t = vx * p.tx + vy * p.ty + vz * p.tz, u = t <= 0 ? 0 : t >= p.L ? 1 : t / p.L, al = t - u * p.L, s = vx * p.sx + vy * p.sy + vz * p.sz, h = vx * p.ux + vy * p.uy + vz * p.uz, rx = p.x0 + (p.x1 - p.x0) * u, ry = p.y0 + (p.y1 - p.y0) * u, rt = t < 0 ? p.t0 : p.t1; this.u = u;
    if (p.sq) { const a = s / rx, b = h / ry, q = Math.sqrt(Math.sqrt(a * a * a * a + b * b * b * b)), e = al / rt; return (Math.sqrt(q * q + e * e) - 1) * Math.min(rx, ry); }
    const a = s / rx, b = h / ry, e = al / rt, k0 = Math.sqrt(a * a + b * b + e * e); if (k0 < 1e-4) return -Math.min(rx, ry); const a1 = a / rx, b1 = b / ry, e1 = e / rt; return k0 * (k0 - 1) / Math.sqrt(a1 * a1 + b1 * b1 + e1 * e1);
  }
  // blended distance over a list of parts
  f(x, y, z, L = this.P) {
    if (x < 0) x = -x; let d = 1e3; const n = L.length;
    for (let i = 0; i < n;) { const p = L[i], c = p.ch; let e = this.d1(p, x, y, z); for (i++; i < n && L[i].ch === c; i++) { const q = this.d1(L[i], x, y, z); if (q < e) e = q; } const k = p.k; if (p.cut) { e = -e; const h = k - Math.abs(d - e); d = Math.max(d, e) + (h > 0 ? h * h / (4 * k) : 0); } else { const h = k - Math.abs(d - e); d = Math.min(d, e) - (h > 0 ? h * h / (4 * k) : 0); } }
    return d;
  }
  near(x, y, z, r) { x = Math.abs(x); return this.P.filter(p => Math.hypot(p.mx - x, p.my - y, p.mz - z) < p.br + r); }
  grad(x, y, z, L, e = .004) { const f = (a, b, c) => this.f(x + a * e, y + b * e, z + c * e, L), p = f(1, -1, -1), q = f(-1, -1, 1), r = f(-1, 1, -1), s = f(1, 1, 1), n = [p - q - r + s, -p - q + r + s, -p + q - r + s], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }
  // march from inside to the skin; returns the point, or null
  ray(o, dir, L = this.P, max = 3) { const l = Math.hypot(...dir), D = dir.map(v => v / l); let t = 0, last = 0; const at = s => this.f(o[0] + D[0] * s, o[1] + D[1] * s, o[2] + D[2] * s, L); let d = at(0); if (d > 0) return null; while (t < max) { last = t; t += Math.max(.008, -d * .7); d = at(t); if (d > 0) { for (let i = 0; i < 8; i++) { const m = (last + t) / 2; if (at(m) > 0) t = m; else last = m; } return [o[0] + D[0] * t, o[1] + D[1] * t, o[2] + D[2] * t]; } } return null; }
  top(z, x = 0) { let y = 6; for (let i = 0; i < 90; i++) { const d = this.f(x, y, z); if (d < .002) break; y -= Math.max(.004, d * .8); } return y; }
  // trunk only, so straps do not run down the legs
  get core() { return this._core ||= this.P.filter(p => p.rig < 0 || !this.rigs[p.rig].leg); }
  // half width of the whole animal at a height, coming in from the side
  side(y, z) { let x = 1.6; for (let i = 0; i < 60; i++) { const d = this.f(x, y, z); if (d < .003) return x; x -= Math.max(.005, d * .8); if (x < 0) return 0; } return x; }
  // joints, colour and tag at a point on the skin
  skin(x, y, z, L) {
    const sx = x < 0 ? -1 : 1, ax = Math.abs(x); L ||= this.near(x, y, z, .12); let W = 0, best = -1, bw = -1, tag = 0, td = 1e9, cw = 0; const R = this.rigs, wa = R.map(() => 0), wb = R.map(() => 0), c = [0, 0, 0]; const ds = []; let dm = 1e9, near = 0;
    for (const p of L) { if (p.cut) { ds.push(null); continue; } const d = this.d1(p, ax, y, z); ds.push(d, this.u); if (d < dm) { dm = d; near = p.tag; } }
    const sig = !this.soft && (near === 'jaw' || near === 'head') ? .009 : this.sig; // skull and jaw part cleanly
    let i = 0; for (const p of L) { if (p.cut) { i++; continue; } const d = ds[i++], u = ds[i++], e = Math.exp(-(d - dm) / sig); W += e; if (p.rig >= 0) { wa[p.rig] += e * (p.wa0 + (p.wa1 - p.wa0) * u); wb[p.rig] += e * (p.wb0 + (p.wb1 - p.wb0) * u); } if (p.c) { const q = Math.exp(-(d - dm) / .012); c[0] += p.c[0] * q; c[1] += p.c[1] * q; c[2] += p.c[2] * q; cw += q; } else cw += 0; if (d < td) { td = d; tag = p.tag; } }
    let plain = 0; i = 0; for (const p of L) { if (p.cut) { i++; continue; } const d = ds[i]; i += 2; if (!p.c) plain += Math.exp(-(d - dm) / .012); }
    R.forEach((r, k) => { const v = Math.max(wa[k], wb[k]); if (v > bw) { bw = v; best = k; } }); const r = best >= 0 && bw > 0 ? R[best] : null, o = { bob: this.bob, tag, cw: cw / (cw + plain || 1), c: cw ? c.map(v => v / cw) : null }; if (!r) return o; W ||= 1; let va = wa[best] / W, vb = wb[best] / W;
    const flip = (j) => j && sx < 0 && r.mirror ? [MIR[j[0]] ?? j[0], -j[1], j[2], j[3]] : j; if (r.mirror) { const m = smooth(0, .07, ax); va *= m; vb *= m; } const amp = j => j[4] ?? 1;
    if (r.a) { const j = flip(r.a); o.a = [...j.slice(0, 4), va * amp(r.a)]; } if (r.b) { const j = flip(r.b); o.b = [...j.slice(0, 4), vb * amp(r.b)]; } if (r.leg) o.bob = this.bob * (1 - vb); if (this.lip && o.a && tag === 'head') { const m = this.lip.joint(y, z); if (m) { o.b = o.a; o.a = m; } } return o;
  }
  // joints only, for things pinned to the skin (spikes, eyes, straps)
  pin(p) { const { a, b, bob } = this.skin(...p); return { a, b, bob }; }

  // slit the skin along the lips, in front of the mouth corner, so a shut mouth can open. this.lip: side(y, z) is
  // the height above the lip line, open(y, z) says whether the point is in front of the corner
  part(tris, info, put) {
    const { side, open, joint } = this.lip, h = new Map(), out = [], at = v => { let q = h.get(v); if (!q) { const { p } = info.get(v); h.set(v, q = { s: side(p[1], p[2]), o: open(p[1], p[2]) }); } return q; }, seen = new Map();
    const cut = (a, b, up) => { if (a > b) [a, b] = [b, a]; const k = a + '_' + b + up; if (seen.has(k)) return seen.get(k); const A = info.get(a), B = info.get(b), sa = at(a).s, sb = at(b).s, t = sa / (sa - sb), mx = (u, v) => u.map((q, i) => q + (v[i] - q) * t), N = mx(A.N, B.N), l = Math.hypot(...N) || 1, p = mx(A.p, B.p), top = sa > 0 ? A : B, neck = top.sk.b || top.sk.a, sk = { ...top.sk, a: neck, b: undefined }; if (!up) { sk.a = joint(p[1] - 1, p[2]); sk.b = neck; } const v = put(p, N.map(q => q / l), sk, A.ao + (B.ao - A.ao) * t, mx(A.c, B.c)); seen.set(k, v); return v; };
    for (let i = 0; i < tris.length; i += 3) { let t = [tris[i], tris[i + 1], tris[i + 2]]; const q = t.map(at), up = q.map(v => v.s > 0), n = up.filter(Boolean).length; if (n === 0 || n === 3 || !q.every(v => v.o)) { out.push(...t); continue; } const one = up.findIndex(v => v === (n === 1)), [p, a, b] = [t[one], t[(one + 1) % 3], t[(one + 2) % 3]], u = n === 1 ? 1 : 0, w = 1 - u; out.push(p, cut(p, a, u), cut(p, b, u), cut(p, a, w), a, b, cut(p, a, w), b, cut(p, b, w)); }
    tris.length = 0; for (const v of out) tris.push(v);
  }

  // mesh the skin inside a box. paint(x,y,z,nx,ny,nz,skin,ao) => linear colour
  mesh(g, box, h, paint, o = {}) {
    g.mark('skin');
    const [[x1], [y0, yt], [z0, zt]] = box, y1 = yt + h * 2, z1 = zt + h * 2, nx = Math.ceil(x1 / h), X = 2 * nx + 1, Y = Math.ceil((y1 - y0) / h) + 1, Z = Math.ceil((z1 - z0) / h) + 1, F = new Float32Array(X * Y * Z).fill(1), id = (i, j, k) => (k * Y + j) * X + i, B = 6, lists = new Map(), key = (i, j, k) => (Math.floor(k / B) * 512 + Math.floor(j / B)) * 512 + Math.floor((i - nx) / B), rad = B * h * .87 + h;
    for (let k = 0; k < Z; k += B) for (let j = 0; j < Y; j += B) for (let i = nx; i < X; i += B) {
      const L = this.near((i - nx + B / 2) * h, y0 + (j + B / 2) * h, z0 + (k + B / 2) * h, rad); if (!L.length || !L.some(p => !p.cut)) continue; lists.set(key(i, j, k), L);
      for (let c = k; c < Math.min(Z, k + B); c++) for (let b = j; b < Math.min(Y, j + B); b++) for (let a = i; a < Math.min(X, i + B); a++) { const v = this.f((a - nx) * h, y0 + b * h, z0 + c * h, L); F[id(a, b, c)] = v; F[id(2 * nx - a, b, c)] = v; }
    }
    const V = new Int32Array(X * Y * Z).fill(-1), E = [0, 1, X, X + 1, X * Y, X * Y + 1, X * Y + X, X * Y + X + 1], ed = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], tris = [], cl = new Map(), hd = o.m === 11 ? g.paintable(paint) : null, gi = new Map();
    const info = new Map(), put = (p, N, sk, ao, c) => { const v = g.point(p, N, { m: o.m ?? 0, a: sk.a, b: sk.b, bob: sk.bob, ...(o.team ? { team: 1 } : {}) }, c); if (hd) { hd.tag.push(sk.tag); hd.C.push(...(sk.c || [0, 0, 0]), sk.cw, ao); hd.V.push(v); gi.set(v, hd.V.length - 1); } if (this.lip) info.set(v, { p, N, sk, ao, c }); return v; };
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      const q = id(i, j, k); let m = 0; for (let e = 0; e < 8; e++) if (F[q + E[e]] < 0) m |= 1 << e; if (m === 0 || m === 255) continue;
      let px = 0, py = 0, pz = 0, n = 0; for (const [a, b] of ed) { if ((m >> a & 1) === (m >> b & 1)) continue; const u = F[q + E[a]], v = F[q + E[b]], t = u / (u - v), ax = a & 1, ay = a >> 1 & 1, az = a >> 2; px += ax + ((b & 1) - ax) * t; py += ay + ((b >> 1 & 1) - ay) * t; pz += az + ((b >> 2) - az) * t; n++; }
      let x = (i - nx + px / n) * h, y = y0 + (j + py / n) * h, z = z0 + (k + pz / n) * h; const bk = key(nx + Math.floor(Math.abs(x) / h), j, k); let L = cl.get(bk); if (!L) { L = this.near((Math.floor(Math.abs(x) / h / B) + .5) * B * h, y0 + (Math.floor(j / B) + .5) * B * h, z0 + (Math.floor(k / B) + .5) * B * h, rad + .06); cl.set(bk, L); }
      let N = this.grad(x, y, z, L); const d = clamp(this.f(x, y, z, L), -h, h) * .9; x -= N[0] * d; y -= N[1] * d; z -= N[2] * d; N = this.grad(x, y, z, L);
      const ao = clamp(this.f(x + N[0] * .05, y + N[1] * .05, z + N[2] * .05, L) / .05, 0, 1) * .55 + clamp(this.f(x + N[0] * .13, y + N[1] * .13, z + N[2] * .13) / .13, 0, 1) * .45, sk = this.skin(x, y, z, L); let c = paint(x, y, z, N[0], N[1], N[2], sk, ao); if (sk.cw > .01) c = mix(c, sk.c, sk.cw); const s = .42 + .58 * Math.pow(ao, .8); 
      V[q] = put([x, y, z], N, sk, ao, c.map(v => v * s));
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tris.push(a, b, c, a, c, d); else tris.push(a, c, b, a, d, c); };
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
      const q = id(i, j, k), s = F[q] < 0; if (s !== F[q + 1] < 0) quad(V[q], V[q - X], V[q - X - X * Y], V[q - X * Y], s); if (s !== F[q + X] < 0) quad(V[q], V[q - X * Y], V[q - X * Y - 1], V[q - 1], s); if (s !== F[q + X * Y] < 0) quad(V[q], V[q - 1], V[q - 1 - X], V[q - X], s);
    }
    if (this.lip) this.part(tris, info, put); g.tris(tris); if (hd) for (const t of tris) hd.T.push(gi.get(t)); g.mark(''); return this;
  }
}
const MIR = { 1: 2, 2: 1, 3: 4, 4: 3, 12: 13, 13: 13 };
