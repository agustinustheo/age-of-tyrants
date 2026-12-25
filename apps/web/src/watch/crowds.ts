// Finds where things stand close together: a fight, an army on the march, villagers at the same wood.
import type { Building, Point, Unit } from '@tyrants/sim';

export interface Dot extends Point {
  /** How much it counts. */
  w: number;
  /** Player number. */
  p: number;
  e?: Unit | Building;
}
export interface Crowd extends Point {
  /** Tiles from the middle within which most of it stands. */
  r: number;
  /** Sum of what the dots count. */
  w: number;
  dots: Dot[];
}

/** Tiles from the densest spot that still count for the middle of a long crowd. */
const REACH = 11;

/** Groups dots that are less than about `cell` tiles apart. The heaviest group comes first. */
export function crowds(dots: readonly Dot[], cell: number): Crowd[] {
  const cells = new Map<number, Dot[]>();
  const at = (x: number, z: number) => (z + 8) * 4096 + x + 8;
  for (const d of dots) {
    const k = at(Math.floor(d.x / cell), Math.floor(d.z / cell));
    const c = cells.get(k);
    if (c) {
      c.push(d);
    } else {
      cells.set(k, [d]);
    }
  }
  const out: Crowd[] = [];
  const done = new Set<number>();
  for (const first of cells.keys()) {
    if (done.has(first)) {
      continue;
    }
    done.add(first);
    const open = [first];
    const group: Dot[] = [];
    for (let k = open.pop(); k !== undefined; k = open.pop()) {
      group.push(...(cells.get(k) ?? []));
      for (const step of [-4097, -4096, -4095, -1, 1, 4095, 4096, 4097]) {
        if (cells.has(k + step) && !done.has(k + step)) {
          done.add(k + step);
          open.push(k + step);
        }
      }
    }
    out.push(crowdOf(group));
  }
  return out.sort((a, b) => b.w - a.w);
}

export function crowdOf(dots: Dot[]): Crowd {
  const all = middle(dots);
  const far = (m: Point) => (d: Dot) => Math.hypot(d.x - m.x, d.z - m.z);
  let m = all;
  if (dots.some((d) => far(all)(d) > REACH)) {
    // a long front: look at its thickest part, not at the empty land between two ends
    let best = -1;
    for (const d of dots) {
      const near = dots.reduce((s, e) => s + (Math.hypot(d.x - e.x, d.z - e.z) < 5 ? e.w : 0), 0);
      if (near > best) {
        best = near;
        m = d;
      }
    }
    m = middle(dots.filter((d) => far(m)(d) < REACH));
  }
  const away = dots.map(far(m)).sort((a, b) => a - b);
  const r = away[Math.min(away.length - 1, Math.floor(away.length * 0.8))] ?? 0;
  return { x: m.x, z: m.z, r, w: dots.reduce((s, d) => s + d.w, 0), dots };
}

function middle(dots: readonly Dot[]): Point {
  let x = 0;
  let z = 0;
  let w = 0;
  for (const d of dots) {
    x += d.x * d.w;
    z += d.z * d.w;
    w += d.w;
  }
  return w ? { x: x / w, z: z / w } : { x: 0, z: 0 };
}
