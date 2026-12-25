// The colors of the players in a battle. Everyone gets the color of their faction, unless it looks too much like one
// that is taken.
import { FACTIONS, PLAYER_COLORS } from './factions.ts';
import type { FactionId } from './ids.ts';

/** For those whose own color is taken. */
const SPARE: readonly string[] = [...PLAYER_COLORS, '#ece6d6', '#e86fb0'];
/** Colors less far apart than this are hard to tell from each other on small units. */
const ALIKE = 145;

const parts = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** How different two colors look, squared: by eye, red and blue count for more or less with the red in them. */
function apart(a: string, b: string): number {
  const [r, g, u] = parts(a);
  const [s, h, v] = parts(b);
  const red = (r + s) / 512;
  return (2 + red) * (r - s) * (r - s) + 4 * (g - h) * (g - h) + (3 - red) * (u - v) * (u - v);
}

const nearest = (c: string, others: readonly string[]): number =>
  Math.min(...others.map((o) => apart(c, o)));

/** In the order of the players, who come first come first. A seat without a faction yet has no color yet. */
export function battleColors(factions: readonly FactionId[]): string[];
export function battleColors(factions: readonly (FactionId | null)[]): (string | null)[];
export function battleColors(factions: readonly (FactionId | null)[]): (string | null)[] {
  const used: string[] = [];
  const own = factions.map((f) => {
    const c = f && FACTIONS[f].color;
    if (!c || nearest(c, used) < ALIKE * ALIKE) {
      return null;
    }
    used.push(c);
    return c;
  });
  return own.map((c, i) => {
    if (c || !factions[i]) {
      return c;
    }
    const free = SPARE.reduce((a, b) => (nearest(b, used) > nearest(a, used) ? b : a));
    used.push(free);
    return free;
  });
}
