// The choices for a battle against computers.
import { painting } from '@tyrants/assets';
import type { FactionDef, FactionId } from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, MAP_SIZES, MAPS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { sidesOf } from '../game/new-battle.ts';
import { $, find } from '../page/dom.ts';
import type { Options } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import type { Action } from './actions.ts';
import type { Choice } from './parts.ts';
import {
  btn,
  dropdown,
  LEVEL_CHOICES,
  lore,
  MAP_CHOICES,
  SIZE_CHOICES,
  SPEED_CHOICES,
  START_CHOICES,
} from './parts.ts';
import { drawPreview } from './preview.ts';
import { chooseToWatch, drawWatchSetup } from './watch-setup.ts';

const FOES: readonly Choice[] = [1, 2, 3, 4, 5].map((n) => [n, n]);
const SIDES: readonly Choice[] = [
  ['ffa', 'Everyone for themselves'],
  ['even', 'Even teams'],
];

/** Play or watch. It stays in the same place, whatever is chosen. */
export const parts = (watch: boolean): string =>
  `<div class="parts" role="group" aria-label="What to do">${part('toPlay', 'Play', !watch)}${part('toWatch', 'Watch', watch)}</div>`;
const part = (id: Action, name: string, on: boolean): string =>
  `<button type="button" data-a="${id}" aria-pressed="${on}">${name}</button>`;

export function drawSetup(g: Game): void {
  if (g.toWatch) {
    drawWatchSetup(g, parts(true));
    return;
  }
  const o = g.options;
  const menu = $('#menu');
  const pick = (name: string, id: keyof Options, choices: readonly Choice[]) =>
    `<label>${name}${dropdown('o', id, o[id], choices)}</label>`;
  const even = o.teams === 'even' && o.foes > 1;
  theme(o.faction);
  const keep = menu.scrollTop;
  menu.innerHTML = `<div class="setup"><h2><span>Choose your banner</span>${parts(false)}${btn('title', 'Back')}</h2><div class="banners"><div class="facs">${Object.values(
    FACTIONS,
  )
    .map((f) => banner(f, f.id === o.faction))
    .join('')}</div>
  ${lore(o.faction)}</div>
  <div class="opts"><canvas width="600" height="300"></canvas>${pick('Map', 'map', MAP_CHOICES)}<small>${MAPS[o.map].desc}</small>${pick('Map size', 'size', SIZE_CHOICES)}<small>${MAP_SIZES[o.size].desc}</small>${pick(even ? 'Other players' : 'Opponents', 'foes', FOES)}${
    o.foes > 1 ? pick('Sides', 'teams', SIDES) : ''
  }${even ? `<small>${sidesOf(o)}</small>` : ''}${pick('Difficulty', 'diff', LEVEL_CHOICES)}<small>${DIFFICULTY[o.diff].desc}</small>${pick('Start', 'start', START_CHOICES)}${pick('Speed', 'speed', SPEED_CHOICES)}${btn('go', 'March', 'go')}</div></div>`;
  menu.scrollTop = keep;
  drawPreview($('.opts canvas', menu), o.map, o.size, o.foes + 1, o.seed, [
    FACTIONS[o.faction].color,
  ]);
}

const banner = (f: FactionDef, chosen: boolean): string =>
  `<button type="button" class="fac" style="--c:${f.color}" aria-pressed="${chosen}" data-f="${f.id}"><img src="${painting(f.id)}" alt=""><span>${f.name}</span></button>`;

export function chooseFaction(g: Game, f: FactionId): void {
  g.options.faction = f;
  play('click');
  drawSetup(g);
  $(`#menu [data-f=${f}]`).focus({ preventScroll: true });
}

/** `id` and `value` come from one of the lists above. */
export function chooseOption(g: Game, id: string, value: string, seat = ''): void {
  if (g.toWatch) {
    chooseToWatch(g, id, value, seat);
    drawSetup(g);
    find(`#menu [data-o=${id}]${seat && `[data-seat="${seat}"]`}`)?.focus({ preventScroll: true });
    return;
  }
  const number = id === 'foes' || id === 'speed';
  Object.assign(g.options, { [id]: number ? Number(value) : value });
  drawSetup(g);
  find(`#menu [data-o=${id}]`)?.focus();
}
