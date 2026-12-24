// The chiselled-stone grain that every panel shares, painted once at the start.
import { context } from './dom.ts';

export function paintGrain(): void {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const x = context(c);
  const d = x.createImageData(192, 192);
  const n = new Float32Array(192 * 192);
  for (let k = 0; k < 5; k++) {
    const s = 3 << k;
    const a = 0.5 / (1 + k * 0.4);
    const g = Array.from({ length: 64 * 64 }, Math.random);
    const m = Math.ceil(192 / s);
    for (let i = 0; i < 192 * 192; i++) {
      const u = (i % 192) / s;
      const v = ((i / 192) | 0) / s;
      const U = u | 0;
      const V = v | 0;
      const f = u - U;
      const h = v - V;
      const q = (a: number, b: number) => g[(b % m) * 64 + (a % m)];
      n[i] +=
        a *
        ((q(U, V) * (1 - f) + q(U + 1, V) * f) * (1 - h) +
          (q(U, V + 1) * (1 - f) + q(U + 1, V + 1) * f) * h -
          0.5);
    }
  }
  for (let i = 0; i < 192 * 192; i++) {
    const v = 122 + n[i] * 62 + (n[i] - n[(i + 193) % 36864]) * 170 + (Math.random() - 0.5) * 14;
    d.data.set([v, v, v, 255], i * 4);
  }
  x.putImageData(d, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}
