// The room before a battle: who plays, on which side, and where.
import { painting } from '@tyrants/assets';
import type { Hub, Lobby, Match, RoomConnection, RoomSettings, Seat } from '@tyrants/net';
import { behind, SEATS, showCode } from '@tyrants/net';
import { DIFFICULTY, FACTIONS } from '@tyrants/sim';
import { $, esc, find } from '../page/dom.ts';
import type { Options } from '../page/storage.ts';
import { readName } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import type { Choice } from '../screens/parts.ts';
import {
  dropdown,
  FACTION_CHOICES,
  friendBtn,
  LEVEL_CHOICES,
  lore,
  MAP_CHOICES,
  nameOf,
  SIZE_CHOICES,
  SPEED_CHOICES,
  START_CHOICES,
} from '../screens/parts.ts';
import { drawPreview } from '../screens/preview.ts';
import type { Friends } from './friends.ts';
import { inviteTo } from './server.ts';
import { LOST, NO_ANSWER, watching } from './words.ts';

const SIDES: readonly Choice[] = Array.from({ length: SEATS }, (_, i) => [i + 1, `Side ${i + 1}`]);
/** Milliseconds after which a host who says nothing is not going to. */
export const PATIENCE = 7000;
/** The HTML of each part as it was last drawn. */
let drawn: Record<string, string> = {};

/** Draws what has changed. False when it had to wait because a finger is `down`. */
export function drawRoom(f: Friends, options: Options, down: boolean): boolean {
  const menu = $('#menu');
  const { match: m, hub, link } = f;
  const lob = m?.lob;
  if (m?.watches && lob && link && !m.refused) {
    if (down) {
      return false;
    }
    drawWaiting(f, m, lob, options);
    return true;
  }
  const me = lob?.seats.find((s) => s.g === m?.tag);
  const shut = m && !lob && performance.now() - f.since > PATIENCE ? NO_ANSWER : null;
  /** The host is still in the battle that has ended here. */
  const again = lob?.cfg && !m?.w && me?.p === link?.id;
  if (!m || !lob || !me || !hub || !link || shut || again) {
    const text = shut || (again ? 'Waiting for the host to open the room again…' : 'Going in…');
    theme(options.faction);
    menu.innerHTML = `<div class="friends"><h2>${f.code ? `Room ${esc(showCode(f.code))}` : 'New battle'} ${friendBtn('out', 'Leave')}</h2><p>${esc(text)}</p></div>`;
    return true;
  }
  // only what has changed is drawn again, and nothing under a finger, so a friend's choice never swallows a click
  if (down) {
    return false;
  }
  theme(me.f);
  if (!find('.room', menu)) {
    drawn = {};
    menu.innerHTML = frame(f.code, m.host);
  }
  const note = link.up() ? f.note : LOST;
  part('note', note ? `<p class="flag" role="status">${esc(note)}</p>` : '');
  for (let i = 0; i < SEATS; i++) {
    part(String(i), lob.seats[i] ? seat(m, lob, lob.seats[i], i) : '');
  }
  part(
    'add',
    m.host && lob.seats.length < SEATS
      ? friendBtn('computer', 'Add a computer player', 'small')
      : '',
  );
  const viewers = watching(lob.w);
  part('watch', viewers ? `<small>${esc(viewers)}</small>` : '');
  part('lore', lore(me.f));
  part('link', address(hub, link));
  part('name', yourName());
  part('set', settings(lob, m.host));
  part('go', m.host ? march(m.why()) : ready(me.r));
  const view = JSON.stringify([lob.map, lob.size, lob.seed, lob.seats.map((s) => s.f)]);
  if (view !== drawn.view) {
    drawn.view = view;
    drawPreview(
      $('.opts canvas', menu),
      lob.map,
      lob.size,
      Math.max(2, lob.seats.length),
      lob.seed,
      lob.seats.map((s) => FACTIONS[s.f].color),
    );
  }
  return true;
}

/** For someone who watches: who is there, and nothing to choose. */
function drawWaiting(f: Friends, m: Match, lob: Lobby, options: Options): void {
  const { cfg, seats } = lob;
  const text = !f.link?.up()
    ? LOST
    : !cfg
      ? 'You are watching. The battle shows here as soon as it begins.'
      : m.stale === lob.seed
        ? 'This battle is over. The next one shows here as soon as it begins.'
        : 'Bringing you to the battle…';
  const who = seats.map(
    (s) =>
      `<li><i style="background:${FACTIONS[s.f].color}"></i><b>${s.k === 'c' ? 'Computer' : esc(s.n)}</b> <span>${FACTIONS[s.f].name}</span></li>`,
  );
  const free = !cfg && seats.length < SEATS;
  const html = `<div class="friends waiting"><h2>Room ${esc(showCode(f.code))} ${friendBtn('out', 'Leave')}</h2><p role="status">${text}</p><ul>${who.join('')}</ul>${free ? `<div class="row">${friendBtn('sit', 'Take a seat')}</div>` : ''}</div>`;
  const menu = $('#menu');
  if (drawn.waiting !== html || !find('.waiting', menu)) {
    theme(options.faction);
    drawn = { waiting: html };
    menu.innerHTML = html;
  }
}

const frame = (code: string, host: boolean): string =>
  `<div class="setup room"><h2>Battle room <span>${host ? '' : friendBtn('look', 'Only watch')}${friendBtn('out', 'Leave')}</span></h2><div class="seats"><div id="r-note"></div>${Array.from({ length: SEATS }, (_, i) => `<div id="r-${i}"></div>`).join('')}<div id="r-add"></div><div id="r-watch"></div></div><div id="r-lore"></div><div class="opts"><canvas width="600" height="300"></canvas><div class="code"><span>Room code</span><b>${esc(showCode(code))}</b></div><div id="r-link"></div><div id="r-name"></div><div id="r-set"></div><div id="r-go"></div></div></div>`;

function part(id: string, html: string): void {
  if (drawn[id] === html) {
    return;
  }
  drawn[id] = html;
  const b = $(`#r-${id}`);
  const focused = document.activeElement as HTMLElement | null;
  const name = b.contains(focused) && focused?.dataset.n;
  b.innerHTML = html;
  if (name) {
    find(`[data-n=${name}]`, b)?.focus({ preventScroll: true });
  }
}

/** One player. Everyone may change their own seat, and the host those of the computers. */
function seat(m: Match, lob: Lobby, s: Seat, i: number): string {
  const own = s.g === m.tag;
  const computer = s.k === 'c';
  const edit = own || (m.host && computer);
  const at = `data-i="${i}"`;
  const level = s.d ?? 'easy';
  const state = computer
    ? edit
      ? dropdown('n', 'level', level, LEVEL_CHOICES, at)
      : `<span>${DIFFICULTY[level].name}</span>`
    : `<span class="${s.r ? 'yes' : ''}">${s.r ? 'Ready' : 'Choosing'}</span>`;
  const tags = (own ? ' <small>you</small>' : '') + (s.p === lob.h ? ' <small>host</small>' : '');
  const choices = edit
    ? dropdown('n', 'faction', s.f, FACTION_CHOICES, at) + dropdown('n', 'team', s.m, SIDES, at)
    : `<span>${FACTIONS[s.f].name}</span><span>Side ${s.m}</span>`;
  return `<div class="seat" style="--c:${FACTIONS[s.f].color}"><img alt="" src="${painting(s.f)}"><div><b>${computer ? 'Computer' : esc(s.n)}${tags}</b>${state}</div>${choices}${m.host && !own ? friendBtn('kick', 'Remove', 'small', at) : '<i></i>'}</div>`;
}

/** How friends get here. */
function address(hub: Hub, link: RoomConnection): string {
  if (hub.kind !== 'server') {
    return '<small>Friends open this same page, choose “Play with friends” and type this code.</small>';
  }
  const url = inviteTo(hub, link);
  const share = 'share' in navigator ? friendBtn('share', 'Share', 'small') : '';
  return url
    ? `<small>Send friends this link. It brings them straight into this room, or lets them watch when no seat is free.</small><u>${esc(url)}</u><div class="row">${friendBtn('copy', 'Copy the link', 'small')}${share}</div>`
    : '<small>Only this computer can reach this server. Start it with <u>pnpm host</u> to let friends in.</small>';
}

const yourName = (): string =>
  `<label>Your name <input data-n="name" maxlength="20" value="${esc(readName())}" placeholder="Player" autocomplete="off"></label>`;

/** The host chooses. The others see it. */
function settings(l: Lobby, host: boolean): string {
  const line = (name: string, id: keyof RoomSettings, choices: readonly Choice[]): string =>
    `<label>${name}${host ? dropdown('n', id, l[id], choices) : `<span>${nameOf(choices, l[id])}</span>`}</label>`;
  return (
    line('Map', 'map', MAP_CHOICES) +
    line('Map size', 'size', SIZE_CHOICES) +
    line('Start', 'start', START_CHOICES) +
    line('Speed', 'speed', SPEED_CHOICES) +
    (!host && behind(l)?.p === l.h
      ? '<small>The host has an older version of the game, where this map is smaller.</small>'
      : '')
  );
}

const march = (why: string | null): string =>
  friendBtn('march', 'March', 'go', why ? 'disabled' : '') +
  (why ? `<small>${esc(why)}</small>` : '');
const ready = (yes: boolean): string =>
  `${friendBtn('ready', yes ? 'Not ready after all' : 'I am ready', yes ? '' : 'go')}<small>${yes ? 'The battle starts when the host is ready too.' : ''}</small>`;
