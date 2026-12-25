// How the captions and lists of a watched battle call the players.
import type { BattleConfig, FactionId, Player } from '@tyrants/sim';
import { FACTIONS } from '@tyrants/sim';

const NUMERAL = ['', ' II', ' III', ' IV', ' V', ' VI'];

/** The name of each seat: its faction, with a numeral when it is there more than once. */
export function seatNames(factions: readonly FactionId[]): string[] {
  const n: Partial<Record<FactionId, number>> = {};
  return factions.map((f) => {
    const k = (n[f] = (n[f] ?? 0) + 1);
    return FACTIONS[f].name + (NUMERAL[k - 1] ?? ` ${k}`);
  });
}

/** Everyone is played by the computer, so there is nothing to do but watch. */
export const allComputers = (cfg: BattleConfig): boolean => cfg.players.every((p) => !!p.ai);

/** The Frostfang Clans attack, everyone else attacks. A friend who plays them goes by their own name. */
export const does = (p: Player, one: string, many: string): string =>
  `${p.name} ${p.faction === 'frost' && p.name.startsWith(FACTIONS.frost.name) ? many : one}`;

export const an = (name: string): string => `${/^[AEIO]/.test(name) ? 'an' : 'a'} ${name}`;

export const listOf = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
