// Finding each other: the open battles, a new one, or a code.
import type { Hub, OpenRoom } from '@tyrants/net';
import { SEATS, showCode } from '@tyrants/net';
import type { MapId } from '@tyrants/sim';
import { MAPS } from '@tyrants/sim';
import { $, esc, find } from '../page/dom.ts';
import type { Options } from '../page/storage.ts';
import { readName } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import { friendBtn } from '../screens/parts.ts';
import type { Friends } from './friends.ts';
import { SERVER } from './server.ts';
import { LOST, whyNot } from './words.ts';

const elsewhere = (text: string, code = ''): string =>
  SERVER
    ? `${text} <a href="${esc(SERVER)}/${code && `?join=${esc(showCode(code))}`}" target="_blank" rel="noopener">${esc(SERVER.replace(/^https?:\/\//, ''))}</a>`
    : '';
const NOWHERE =
  'Playing with friends does not work on this page, because it did not come from a game server. Ask the friend who runs the server for its address. To run one yourself, start the game with <code>pnpm host</code> and open the address it prints.';

export function drawFinder(f: Friends, options: Options): void {
  const menu = $('#menu');
  const typed = find<HTMLInputElement>('[data-n=code]', menu)?.value || '';
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.n;
  theme(options.faction);
  menu.innerHTML = `<div class="friends"><h2>Play with friends ${friendBtn('title', 'Back')}</h2>${f.note ? `<p class="flag" role="alert">${esc(f.note)}</p>` : ''}${
    f.asked
      ? choice()
      : `<label>Your name <input data-n="name" maxlength="20" value="${esc(readName())}" placeholder="Player" autocomplete="off"></label>
    ${f.hub ? battles(f.hub, typed) : searching(f)}`
  }</div>`;
  if (focused) {
    find(`[data-n=${focused}]`, menu)?.focus();
  }
}

/** They still have a town elsewhere. */
const choice = (): string =>
  `<p>You still have a town in another battle with friends. If you go on, you give it up and a computer keeps it.</p><div class="row">${friendBtn('back', 'Return to that battle', 'go')}${friendBtn('anyway', 'Give it up and go on')}</div>`;

const searching = (f: Friends): string =>
  f.failed
    ? `<p>${f.full ? whyNot('today', '') : elsewhere('This page cannot reach the game server. Open the game there to play with friends:', f.code) || NOWHERE}</p><div class="row">${friendBtn('retry', 'Try again')}</div>`
    : '<p>Looking for the server…</p>';

const battles = (hub: Hub, typed: string): string =>
  `${hub.up ? '' : `<p class="flag" role="status">${LOST}</p>`}${hub.kind === 'room' ? claude() : ''}<div class="row">${friendBtn('host', 'Open a new battle', 'go')}</div><form class="row" data-n="codeform"><label>Or join with a code <input data-n="code" maxlength="300" value="${esc(typed)}" placeholder="F7K3M" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Code or link"></label><button class="btn">Join</button></form>${
    hub.listed
      ? `<section><h3>Open battles</h3>${hub.games.map(game).join('') || '<p>Nobody has opened a battle yet.</p>'}</section>`
      : '<p class="hint">When you open a battle you get a link to send to your friends. Only people with the link or the code can join.</p>'
  }`;

/** On a page at claude.ai without a server that it can reach. */
const claude = (): string =>
  `<p>Here you can play with signed-in members of the owner’s organization and people invited to this page. They open this same page and type your code. ${elsewhere('Everybody else can play at')}</p>`;

/** One open battle. All of it comes from other players. */
const game = (r: OpenRoom): string =>
  `<div class="game"><span><b>${esc(r.host || 'Someone')}</b> on ${esc(MAPS[r.map as MapId]?.name || 'an unknown map')}, ${r.n} of ${SEATS} seats taken</span>${friendBtn('join', 'Join', '', `data-code="${esc(r.code)}"`)}</div>`;
