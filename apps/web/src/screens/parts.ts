// Pieces that several screens share.
import { painting } from '@tyrants/assets';
import type { Speed } from '@tyrants/net';
import { SPEEDS, STARTS } from '@tyrants/net';
import type { FactionId, StartId } from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, MAP_SIZES, MAPS, UNITS } from '@tyrants/sim';
import type { FriendAction } from '../online/actions.ts';
import { esc } from '../page/dom.ts';
import { unitIcon } from '../view/sprites/icons.ts';
import type { Action } from './actions.ts';

/** What a control belongs to: the game (data-a and data-o) or playing with friends (data-n). */
type Attribute = 'a' | 'o' | 'n';

/** A button. `extra` goes into the tag as it is. */
const button = (
  attribute: Attribute,
  id: string,
  text: string,
  look: string,
  extra: string,
): string =>
  `<button type="button" class="btn ${look}" data-${attribute}="${id}" ${extra}>${text}</button>`;
/** A button for one of the ACTIONS of the game. */
export const btn = (id: Action, text: string, look = ''): string => button('a', id, text, look, '');
/** A button for something that has to do with other players. */
export const friendBtn = (id: FriendAction, text: string, look = '', extra = ''): string =>
  button('n', id, text, look, extra);

export type Choice = readonly [value: string | number, name: string | number];
export const dropdown = (
  attribute: Attribute,
  id: string,
  now: string | number | undefined,
  choices: readonly Choice[],
  extra = '',
): string =>
  `<select data-${attribute}="${id}" aria-label="${id}" ${extra}>${choices
    .map(
      ([value, name]) =>
        `<option value="${value}"${String(value) === String(now) ? ' selected' : ''}>${esc(name)}</option>`,
    )
    .join('')}</select>`;

export const nameOf = (choices: readonly Choice[], value: string | number): string =>
  String(choices.find((c) => String(c[0]) === String(value))?.[1] ?? '');

const named = (table: Record<string, { name: string }>): Choice[] =>
  Object.entries(table).map(([id, { name }]) => [id, name]);
export const MAP_CHOICES = named(MAPS);
export const SIZE_CHOICES = named(MAP_SIZES);
export const LEVEL_CHOICES = named(DIFFICULTY);
export const FACTION_CHOICES = named(FACTIONS);
const START_NAME: Record<StartId, string> = {
  standard: 'Standard',
  high: 'High resources',
  tyrant: 'Tyrant Age, everything open',
};
export const START_CHOICES: readonly Choice[] = STARTS.map((s) => [s, START_NAME[s]]);
const SPEED_NAME: Record<Speed, string> = { 1: 'Slow', 1.5: 'Normal', 2: 'Fast', 3: 'Very fast' };
export const SPEED_CHOICES: readonly Choice[] = SPEEDS.map((s) => [s, SPEED_NAME[s]]);

/** Where to look in each painting, in % from the left, when there is no room for its whole width. */
const FOCUS: Record<FactionId, number> = {
  iron: 32,
  emerald: 15,
  ivory: 75,
  pale: 100,
  frost: 75,
  sapphire: 85,
  jade: 65,
  sky: 80,
};

/** What a faction is like, with a painting of it. */
export function lore(f: FactionId): string {
  const { name, motto, perks, unique, color } = FACTIONS[f];
  const u = UNITS[unique];
  return `<div class="lore"><img alt="" src="${unitIcon(unique, color)}"><div><h3>${name}</h3><em>${motto}</em><ul>${perks.map((p) => `<li>${p}</li>`).join('')}<li><b>${u.name}:</b> ${u.desc}</li></ul></div><div class="scene" style="background-image:url(${painting(f)});background-position-x:${FOCUS[f]}%"></div></div>`;
}
