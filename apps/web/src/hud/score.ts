import type { Player, World } from '@tyrants/sim';

/** What the lists of players are sorted by. It decides nothing. */
export const score = (p: Player): number =>
  Math.round(
    p.stat.gathered * 0.1 +
      p.stat.trained * 4 +
      p.stat.kills * 15 +
      (p.stat.razed || 0) * 30 +
      p.stat.converted * 20 +
      p.age * 250 +
      p.techs.size * 20,
  );

export const byScore = (w: World): Player[] =>
  w.players.slice(1).sort((a, b) => score(b) - score(a));
