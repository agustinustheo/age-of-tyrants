// Where each unit of a group stands, seen from the point it was sent to.
import type { FormationId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { cos, sin } from './exact.ts';
import type { Spot, Unit } from './types.ts';

/** A unit and the place it takes. */
export type Slot = [unit: Unit, x: number, z: number];

/**
 * How far from one of a spread group a blast may land without hurting it: the widest bomb of a Skybomber, with every
 * technology, and some room for people who are not quite in their place.
 */
const SPREAD = 2.3;
/** A row of a spread group stands behind the gaps of the row before it. */
const HEX = 0.866;

/** Tiles between two of these in a spread group. */
export const spreadOf = (r: number): number => SPREAD + r;

/** From the front of a formation to its rear. */
export function rankOf(u: Unit): number {
  const d = UNITS[u.type];
  return d.cat === 'siege'
    ? 3
    : d.cat === 'monk' || d.cat === 'villager'
      ? 2
      : d.range > 1.5
        ? 1
        : 0;
}

/** Room a unit keeps beside it. Between siege weapons there is a lane that a soldier fits through. */
const roomBeside = (u: Unit): number => (UNITS[u.type].cat === 'siege' ? 0.5 : 0.2);

export function formationSlots(
  us: readonly Unit[],
  x: number,
  z: number,
  form: FormationId,
  dir: number,
  at: (u: Unit) => Spot = (u) => [u.x, u.z],
): Slot[] {
  const fx = sin(dir);
  const fz = cos(dir);
  const rx = fz;
  const rz = -fx;
  // whoever is in front stays in front, and whoever is on the left stays on the left, so that paths do not cross
  const lat = new Map<Unit, number>();
  const ahead = new Map<Unit, number>();
  for (const u of us) {
    const [a, b] = at(u);
    lat.set(u, a * rx + b * rz);
    ahead.set(u, a * fx + b * fz);
  }
  const byLat = (a: Unit, b: Unit) => (lat.get(a) ?? 0) - (lat.get(b) ?? 0);
  const byDepth = (a: Unit, b: Unit) => (ahead.get(b) ?? 0) - (ahead.get(a) ?? 0);
  const inRanks = (group: readonly Unit[]) =>
    [...group].sort((a, b) => rankOf(a) - rankOf(b) || a.r - b.r || byDepth(a, b));
  const out: Slot[] = [];

  /** The next row: as many as fit, all of one rank. */
  const nextRow = (list: readonly Unit[], i: number, per: number): Unit[] => {
    const R = rankOf(list[i]);
    return list
      .slice(i, i + per)
      .filter((u) => rankOf(u) === R)
      .sort(byLat);
  };

  const rows = (group: readonly Unit[], cx: number, cz: number, per: number) => {
    const list = inRanks(group);
    let back = 0;
    for (let i = 0; i < list.length;) {
      const row = nextRow(list, i, per);
      i += row.length;
      const rr = Math.max(...row.map((u) => u.r));
      const room = Math.max(...row.map(roomBeside));
      const sp = rr * 2 + room;
      back += rr;
      row.forEach((u, j) => {
        const s = (j - (row.length - 1) / 2) * sp;
        out.push([u, cx + rx * s - fx * back, cz + rz * s - fz * back]);
      });
      back += rr + room - 0.05;
    }
  };

  const spread = (per: number) => {
    const list = inRanks(us);
    let back = 0;
    let before = 0;
    let odd = false;
    for (let i = 0; i < list.length;) {
      const row = nextRow(list, i, per);
      i += row.length;
      const sp = spreadOf(Math.max(...row.map((u) => u.r)));
      if (before) {
        back += before === sp ? sp * HEX : Math.max(before, sp);
        odd = !odd;
      }
      const first = -((row.length - 1) >> 1) - (odd ? 0.5 : 0);
      row.forEach((u, j) => {
        const s = (first + j) * sp;
        out.push([u, x + rx * s - fx * back, z + rz * s - fz * back]);
      });
      before = sp;
    }
  };

  const n = us.length;
  const per = Math.max(3, Math.ceil(Math.sqrt(n * 2.4)));
  if (form === 'stagger') {
    // wide gaps make it large enough: not as broad as a line
    spread(Math.max(3, Math.ceil(Math.sqrt(n * 1.6))));
  } else if (form === 'box' && n > 4) {
    const m = Math.ceil(Math.sqrt(n));
    const cells: Spot[] = [];
    for (let b = 0; b < m; b++) {
      for (let a = 0; a < m; a++) {
        cells.push([a - (m - 1) / 2, b - (m - 1) / 2]);
      }
    }
    // the outer ring first, and of that the front
    cells.sort(
      (a, b) =>
        Math.max(Math.abs(b[0]), Math.abs(b[1])) - Math.max(Math.abs(a[0]), Math.abs(a[1])) ||
        b[1] - a[1],
    );
    const sp = Math.max(...us.map((u) => u.r)) * 1.7 + 0.3;
    const list = inRanks(us);
    for (let i = 0; i < n;) {
      const R = rankOf(list[i]);
      const same = list.filter((u) => rankOf(u) === R).sort(byDepth);
      const mine = cells.slice(i, i + same.length).sort((p, q) => q[1] - p[1] || p[0] - q[0]);
      i += same.length;
      for (let k = 0; k < mine.length;) {
        const row = mine.filter((c) => c[1] === mine[k][1]);
        same
          .slice(k, k + row.length)
          .sort(byLat)
          .forEach((u, j) => {
            const [a, b] = row[j];
            out.push([u, x + rx * a * sp + fx * b * sp, z + rz * a * sp + fz * b * sp]);
          });
        k += row.length;
      }
    }
  } else if (form === 'flank' && n > 3) {
    // each wing gets its share of every kind; the left one those who are on the left
    const left: Unit[] = [];
    const right: Unit[] = [];
    for (const R of [0, 1, 2, 3]) {
      const kind = us.filter((u) => rankOf(u) === R).sort(byLat);
      const half = left.length <= right.length ? Math.ceil(kind.length / 2) : kind.length >> 1;
      left.push(...kind.slice(0, half));
      right.push(...kind.slice(half));
    }
    const gap = Math.max(3, Math.sqrt(n) * 0.9 + 1.5);
    const wing = Math.max(2, Math.ceil(per / 2));
    rows(left, x - rx * gap, z - rz * gap, wing);
    rows(right, x + rx * gap, z + rz * gap, wing);
  } else {
    rows(us, x, z, per);
  }
  return out;
}
