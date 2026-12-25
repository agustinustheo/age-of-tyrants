// What the player reads about saved battles.
import type { About, SaveInfo, Trouble } from './record.ts';
import { factionName } from './record.ts';
import type { Shelf } from './shelf.ts';

export const TROUBLE: Record<Trouble, string> = {
  full: 'There is no room left in this browser. Delete some saved battles, or save this one to a file.',
  blocked: 'This browser did not let the game save. You can still save the battle to a file.',
  gone: 'That saved battle is no longer there.',
  newer: 'That battle was made by a newer version of the game. Reload the page and try again.',
  damaged: 'That saved battle is damaged and cannot be opened.',
  foreign: 'That file is not a saved battle.',
  large: 'That file is too large to be a saved battle.',
};

/** What this browser will not keep. Nothing when all is well. */
export const KEEPING: Record<Shelf['kind'], string> = {
  database: '',
  small:
    'This browser gives the game only a little room, so just a few battles fit. Save the ones you care about to a file.',
  memory:
    'This browser does not let the game store anything. Your saved battles are gone when you close or reload this page. To keep one, save it to a file.',
};

/** "today at 14:32". Days are in English like the rest of the game, the clock as the player has it. */
export function dayAndTime(when: number, now = Date.now()): string {
  const d = new Date(when);
  const today = new Date(now);
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).getTime();
  const time = d
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s/g, '\u00a0');
  if (when >= midnight && when <= now + 60000) {
    return `today at ${time}`;
  }
  if (when >= yesterday && when < midnight) {
    return `yesterday at ${time}`;
  }
  const year = d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' as const };
  const day = d.toLocaleDateString('en', { month: 'long', day: 'numeric', ...year });
  return `${day} at ${time}`;
}

const some = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;
/** "1 hour 5 minutes" */
export function playTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m < 1) {
    return 'less than a minute';
  }
  const h = Math.floor(m / 60);
  return [h && some(h, 'hour'), m % 60 && some(m % 60, 'minute')].filter(Boolean).join(' ');
}

const both = (names: string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
/** "With the Jade Dynasty against the Iron Dominion and the Pale Covenant" */
export function sides({ others, faction, watched }: About): string {
  if (watched) {
    return `The ${both([faction, ...others.map((o) => o.faction)].map(factionName))}`;
  }
  const names = (ally: boolean) =>
    both(others.filter((o) => o.ally === ally).map((o) => `the ${factionName(o.faction)}`));
  const friends = names(true);
  const foes = names(false);
  const text = [friends && `with ${friends}`, foes && `against ${foes}`].filter(Boolean).join(' ');
  return text && text[0].toUpperCase() + text.slice(1);
}

export const titleOf = (s: SaveInfo): string => (s.kind === 'auto' ? 'Autosave' : s.name);
