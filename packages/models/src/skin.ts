// Painted skins. The dinosaurs are simple shapes; their depth comes from a 2D painting wrapped
// around them. The model is flattened into a side, a top and a front view, each view is painted
// (markings, muscle shading, wrinkles, creases, speckle) and the shader wraps the three together.
import * as THREE from '../vendor/three.module.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// one flattened view: u and v are the picture axes, d the axis towards the painter
function flatten(H, w, h, uv, depth, face) {
  const n = w * h, Z = new Float32Array(n).fill(-1e9), I = new Int32Array(n).fill(-1), B = new Float32Array(n * 3), { P, N, T } = H;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2]; if (face(N, a, b, c) <= 0) continue; const [ax, ay] = uv(P, a), [bx, by] = uv(P, b), [cx, cy] = uv(P, c), D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-6) continue; const za = depth(P, a), zb = depth(P, b), zc = depth(P, c);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - .5)), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx) + .5)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - .5)), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy) + .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D, r = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D, p = 1 - q - r; if (p < -.02 || q < -.02 || r < -.02) continue; const z = p * za + r * zb + q * zc, i = y * w + x; if (z > Z[i]) { Z[i] = z; I[i] = t; B[i * 3] = p; B[i * 3 + 1] = r; B[i * 3 + 2] = q; } }
  } return { Z, I, B, w, h };
}
// mean height of the painted neighbours, by running sums
function blur(V, r) { const { Z, I, w, h } = V, A = new Float32Array(w * h), C = new Float32Array(w * h), A2 = new Float32Array(w * h), C2 = new Float32Array(w * h); for (let y = 0; y < h; y++) { let s = 0, c = 0; const at = x => x >= 0 && x < w && I[y * w + x] >= 0; for (let x = -r; x < w; x++) { if (at(x + r)) { s += Z[y * w + x + r]; c++; } if (at(x - r - 1)) { s -= Z[y * w + x - r - 1]; c--; } if (x >= 0) { A[y * w + x] = s; C[y * w + x] = c; } } } for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += A[(y + r) * w + x]; c += C[(y + r) * w + x]; } if (y - r - 1 >= 0) { s -= A[(y - r - 1) * w + x]; c -= C[(y - r - 1) * w + x]; } if (y >= 0) { A2[y * w + x] = s; C2[y * w + x] = c; } } } for (let i = 0; i < A2.length; i++) A2[i] /= C2[i] || 1; return A2; }

const enc = v => { v = clamp(v, 0, 1); return (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055) * 255; };
export function paintSkin(H) {
  const { P, N, C, tag, paint } = H, n = P.length / 3; let x1 = 0, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x1 = Math.max(x1, Math.abs(P[i * 3])); y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
  const g = 3, D = 640 / Math.max(z1 - z0, y1 - y0), L = Math.ceil((z1 - z0) * D) + 2 * g, Hh = Math.ceil((y1 - y0) * D) + 2 * g, Wd = Math.ceil(x1 * D) + 2 * g, W = L + Wd, Ht = Hh + Wd, out = new Uint8Array(W * Ht * 4), S = 1 / H.s;
  const zu = i => (P[i * 3 + 2] - z0) * D + g, yu = i => (P[i * 3 + 1] - y0) * D + g, xu = i => Math.max(0, P[i * 3]) * D + g, sum = (N, a, b, c, k) => N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k], half = H.T.filter((_, i, T) => { const t = i - i % 3; return Math.max(P[T[t] * 3], P[T[t + 1] * 3], P[T[t + 2] * 3]) > 0; }), h2 = { ...H, T: half };
  const views = [[0, 0, flatten(h2, L, Hh, (_, i) => [zu(i), yu(i)], (_, i) => P[i * 3], (N, a, b, c) => sum(N, a, b, c, 0)), v => v / x1], [0, Hh, flatten(h2, L, Wd, (_, i) => [zu(i), xu(i)], (_, i) => P[i * 3 + 1], (N, a, b, c) => sum(N, a, b, c, 1)), v => (v - y0) / (y1 - y0)], [L, 0, flatten(h2, Wd, Hh, (_, i) => [xu(i), yu(i)], (_, i) => P[i * 3 + 2], (N, a, b, c) => sum(N, a, b, c, 2)), v => (v - z0) / (z1 - z0)]];
  for (const [ox, oy, V, al] of views) {
    const { w, h, Z, I, B } = V, r = [.007, .018, .045].map(k => Math.max(2, Math.round(k * 640))), bl = r.map(q => blur(V, q)), done = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, t = I[i]; if (t < 0) continue; const T = half, k = [T[t], T[t + 1], T[t + 2]], b = [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]], mixv = (A, st, o) => A[k[0] * st + o] * b[0] + A[k[1] * st + o] * b[1] + A[k[2] * st + o] * b[2], m = b[0] > b[1] ? (b[0] > b[2] ? 0 : 2) : b[1] > b[2] ? 1 : 2; let nx = mixv(N, 3, 0), ny = mixv(N, 3, 1), nz = mixv(N, 3, 2); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      // hollows go dark and raised muscle goes light, at three brush sizes
      const c1 = clamp((bl[0][i] - Z[i]) * D / r[0], -1, 1), c2 = clamp((bl[1][i] - Z[i]) * D / r[1], -1, 1), c3 = clamp((bl[2][i] - Z[i]) * D / r[2], -1, 1), cav = c1 * .9 + c2 * .75 + c3 * .4;
      const sk = { tag: tag[k[m]], cw: mixv(C, 5, 3), c: [mixv(C, 5, 0), mixv(C, 5, 1), mixv(C, 5, 2)] }, ao = mixv(C, 5, 4), c = paint(mixv(P, 3, 0) * S, (mixv(P, 3, 1) - H.y) * S, (mixv(P, 3, 2) - H.z) * S, nx, ny, nz, sk, ao, cav), o = ((oy + y) * W + ox + x) * 4;
      const s = .42 + .58 * Math.pow(ao, .7); for (let q = 0; q < 3; q++) out[o + q] = enc(c[q] * s); out[o + 3] = clamp(al(Z[i]), 0, 1) * 255; done[i] = 1;
    }
    // bleed the paint past the outline so edges never pick up blank canvas
    for (let e = 0; e < 3; e++) { const add = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (done[i]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b; if (u < 0 || v < 0 || u >= w || v >= h || !done[v * w + u]) continue; add.push([i, ((oy + y) * W + ox + x) * 4, ((oy + v) * W + ox + u) * 4]); break; } } for (const [i, o, f] of add) { done[i] = 1; for (let q = 0; q < 4; q++) out[o + q] = out[f + q]; } }
  }
  return { px: out, o: [H.x, y0 - g / D, z0 - g / D, D], s: [L, Hh, 1 / W, 1 / Ht], r: [x1, y1 - y0, z1 - z0, 1], w: W, h: Ht };
}
// plain pixels to a texture and shader uniforms
export function skinTexture(k) {
  const V = a => new THREE.Vector4(...a), tx = new THREE.DataTexture(k.px, k.w, k.h, THREE.RGBAFormat); tx.colorSpace = THREE.SRGBColorSpace; tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.anisotropy = 4; tx.needsUpdate = true;
  return { tx, o: V(k.o), s: V(k.s), r: V(k.r) };
}
