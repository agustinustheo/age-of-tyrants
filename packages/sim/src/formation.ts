// Where each unit of a group stands.
import type { FormationId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { cos, sin } from './exact.ts';
import type { Spot, Unit } from './types.ts';

/** A unit and the place it takes. */
export type Slot = [unit: Unit, x: number, z: number];

export function formationSlots(
  us: Unit[],
  x: number,
  z: number,
  form: FormationId,
  dir: number,
): Slot[] {
  const rank = (u: Unit) => {
    const c = UNITS[u.type].cat;
    return c === 'siege'
      ? 3
      : c === 'monk' || c === 'villager'
        ? 2
        : UNITS[u.type].range > 1.5
          ? 1
          : 0;
  };
  const fx = sin(dir);
  const fz = cos(dir);
  const rx = cos(dir);
  const rz = -sin(dir);
  const lat = (u: Unit) => u.x * rx + u.z * rz;
  const k = form === 'stagger' ? 1.75 : 1;
  const out: Slot[] = [];
  const rows = (group: Unit[], cx: number, cz: number, per: number) => {
    const list = [...group].sort((a, b) => rank(a) - rank(b) || a.r - b.r);
    let back = 0;
    for (let i = 0; i < list.length;) {
      let n = Math.min(per, list.length - i);
      let row = list.slice(i, i + n);
      const R = rank(row[0]);
      row = row.filter((u) => rank(u) === R);
      n = row.length;
      i += n;
      row.sort((a, b) => lat(a) - lat(b));
      const rr = Math.max(...row.map((u) => u.r));
      const sp = (rr * 2 + 0.2) * k;
      back += rr * k;
      row.forEach((u, j) => {
        const s = (j - (n - 1) / 2) * sp + (form === 'stagger' && ((i / per) | 0) % 2 ? sp / 2 : 0);
        out.push([u, cx + rx * s - fx * back, cz + rz * s - fz * back]);
      });
      back += rr * k + 0.15;
    }
  };
  const n = us.length;
  const per = Math.max(3, Math.ceil(Math.sqrt(n * 2.4)));
  if (form === 'box' && n > 4) {
    const m = Math.ceil(Math.sqrt(n));
    const cells: Spot[] = [];
    for (let b = 0; b < m; b++) {
      for (let a = 0; a < m; a++) {
        cells.push([a - (m - 1) / 2, b - (m - 1) / 2]);
      }
    }
    cells.sort(
      (a, b) =>
        Math.max(Math.abs(b[0]), Math.abs(b[1])) - Math.max(Math.abs(a[0]), Math.abs(a[1])) ||
        b[1] - a[1],
    );
    const l = [...us].sort((a, b) => rank(a) - rank(b));
    const sp = Math.max(...us.map((u) => u.r)) * 1.7 + 0.3;
    l.forEach((u, i) => {
      const [a, b] = cells[i];
      out.push([u, x + rx * a * sp + fx * b * sp, z + rz * a * sp + fz * b * sp]);
    });
  } else if (form === 'flank' && n > 3) {
    const l = [...us].sort((a, b) => rank(a) - rank(b) || lat(a) - lat(b));
    const A: Unit[] = [];
    const B: Unit[] = [];
    for (const u of l) {
      (A.length <= B.length ? A : B).push(u);
    }
    const gap = Math.max(3, Math.sqrt(n) * 0.9 + 1.5);
    const pp = Math.max(2, Math.ceil(per / 2));
    rows(A, x - rx * gap, z - rz * gap, pp);
    rows(B, x + rx * gap, z + rz * gap, pp);
  } else {
    rows(us, x, z, per);
  }
  return out;
}
