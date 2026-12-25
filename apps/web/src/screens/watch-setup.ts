// The other side of the setup screen: the computer players of a battle to watch.
import { painting } from '@tyrants/assets';
import { MAPS } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import type { WatchOptions, WatchSeat } from '../page/storage.ts';
import { TIME_LIMITS } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import { hasFoes, seatColors } from '../watch/new-battle.ts';
import type { Choice } from './parts.ts';
import {
  btn,
  dropdown,
  FACTION_CHOICES,
  LEVEL_CHOICES,
  MAP_CHOICES,
  SIZE_CHOICES,
  START_CHOICES,
} from './parts.ts';
import { drawPreview } from './preview.ts';

const PLAYERS: readonly Choice[] = [2, 3, 4, 5, 6].map((n) => [n, n]);
const SIDES: readonly Choice[] = [1, 2, 3, 4, 5, 6].map((n) => [n, `Side ${n}`]);
const LIMITS: readonly Choice[] = TIME_LIMITS.map((m) => [m, m ? `${m} minutes` : 'None']);
const FACTION: readonly Choice[] = [['random', 'Any faction'], ...FACTION_CHOICES];

/** `parts` is the switch between playing and watching. */
export function drawWatchSetup(g: Game, parts: string): void {
  const o = g.watchOptions;
  const menu = $('#menu');
  const pick = (name: string, id: keyof WatchOptions, choices: readonly Choice[]) =>
    `<label>${name}${dropdown('o', id, String(o[id]), choices)}</label>`;
  theme(g.options.faction);
  const seats = o.seats.slice(0, o.players);
  const colors = seatColors(seats.map((s) => s.faction));
  const keep = menu.scrollTop;
  menu.innerHTML = `<div class="setup watch"><h2><span>Choose who fights</span>${parts}${btn('title', 'Back')}</h2><div class="seats">${seats
    .map((s, i) => seat(s, i, colors[i]))
    .join(
      '',
    )}<p class="hint">Computer players fight, and the camera finds the action by itself.</p></div>
  <div class="opts"><canvas width="600" height="300"></canvas>${pick('Map', 'map', MAP_CHOICES)}<small>${MAPS[o.map].desc}</small>${pick('Map size', 'size', SIZE_CHOICES)}${pick('Players', 'players', PLAYERS)}${pick('Start', 'start', START_CHOICES)}${pick('Time limit', 'limit', LIMITS)}<small>${why(o)}</small>${btn('watchGo', 'Watch', 'go')}</div></div>`;
  menu.scrollTop = keep;
  $<HTMLButtonElement>('[data-a=watchGo]', menu).disabled = !hasFoes(o);
  drawPreview(
    $('.opts canvas', menu),
    o.map,
    o.size,
    o.players,
    g.options.seed,
    colors.map((c) => c ?? '#fff'),
  );
}

/** What the time limit means, or why the battle cannot begin. */
function why(o: WatchOptions): string {
  if (!hasFoes(o)) {
    return '<b>Put the players on at least two sides.</b>';
  }
  return o.limit
    ? 'Of battle time. Then the highest score wins.'
    : 'Some battles never end by themselves.';
}

function seat(s: WatchSeat, i: number, color: string | null): string {
  const at = `data-seat="${i}"`;
  const picture =
    s.faction === 'random'
      ? `<div class="any">${svg('help')}</div>`
      : `<img alt="" src="${painting(s.faction)}">`;
  return `<div class="seat" style="--c:${color ?? '#6d675d'}">${picture}${dropdown('o', 'faction', s.faction, FACTION, at)}${dropdown('o', 'level', s.level, LEVEL_CHOICES, at)}${dropdown('o', 'side', s.side, SIDES, at)}</div>`;
}

/** `id` and `value` come from one of the lists above, `seat` from the seat it is in. */
export function chooseToWatch(g: Game, id: string, value: string, seat: string): void {
  const number = id === 'players' || id === 'limit' || id === 'side';
  const change = { [id]: number ? Number(value) : value };
  Object.assign(seat ? g.watchOptions.seats[Number(seat)] : g.watchOptions, change);
}
