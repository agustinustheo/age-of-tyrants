// What the player is told when something about playing with friends does not work: what happened, and what to do.
import type { Failure, Viewer } from '@tyrants/net';

export const BAD_CODE =
  'A code is five letters and numbers, like F7K3M. You can also paste the link.';
export const BAD_LINK =
  'That invitation link is not complete. Ask your friend to send it again, or type the code.';
export const LOST = 'Connection lost. Trying to reach the server again…';
export const NO_ANSWER =
  'The host does not answer. Wait a little, or leave and ask your friend to open a new battle.';
export const ALL_LEFT = 'Everyone has left this battle, so it is over.';
export const ENDED = 'Everyone has left that battle, so it is over.';
export const UNREACHABLE =
  'The server no longer has this battle. You can leave from the game menu.';
export const NO_3D =
  'This browser could not start 3D graphics, so the battle cannot be shown. Turn on hardware acceleration or try another browser.';
export const NO_WORLD = 'The battle could not be opened in this browser.';

/** When a new day begins for the server, on this player's clock. */
function tomorrow(): string {
  const day = 86_400_000;
  const next = new Date(Math.ceil(Date.now() / day) * day);
  return next.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Why someone did not get into a room. `code` as they know it. */
export function whyNot(no: Failure, code: string): string {
  const room = code ? `room ${code}` : 'a room';
  switch (no) {
    case 'missing':
      return `There is no ${room} here. Check the code with your friend. A code only works at the address where the battle was opened, so it is easiest to ask for the link.`;
    case 'over':
      return `Everyone has left ${room}, so it is closed. Ask your friend to open a new battle.`;
    case 'away':
      return `Nobody is in ${room} at the moment. Ask your friend to go back to it, then try again.`;
    case 'full':
      return `All six seats in ${room} are taken. If one belongs to a computer, the host can remove it to make space for you.`;
    case 'begun':
      return `The battle in ${room} has already begun. You can join when your friends are back in the room after it, or ask them to open a new one.`;
    case 'crowded':
      return `Six people are already watching ${room}. Try again when one of them has gone.`;
    case 'busy':
      return 'The server has no space for another battle right now. Try again in a few minutes.';
    case 'many':
      return 'Too many tries in a short time. Wait a minute, then try again.';
    case 'site':
      return 'This page may not use the game server.';
    case 'stopping':
      return 'The server is starting again. Try again in a few seconds.';
    case 'today':
      return `Online play is full for today. It opens again at ${tomorrow()}. Battles against the computer still work.`;
    case 'idle':
      return `Nothing happened in ${room} for hours, so it was closed. You can open a new battle.`;
    case 'lost':
      return 'The server does not answer. Check your internet connection, then try again.';
  }
}

/** Who watches, for the players. Empty when nobody does. */
export function watching(who: readonly Viewer[]): string {
  const names = who.map((v) => v.n).filter(Boolean);
  if (!who.length) {
    return '';
  }
  if (names.length < who.length || who.length > 2) {
    return who.length > 1 ? `${who.length} people are watching` : 'Someone is watching';
  }
  return `${names.join(' and ')} ${who.length > 1 ? 'are' : 'is'} watching`;
}
