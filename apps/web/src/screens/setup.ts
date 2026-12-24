// The choices for a battle against computers.
import { painting } from '@tyrants/assets';
import type { FactionDef, FactionId } from '@tyrants/sim';
import { FACTIONS, MAP_SIZES, MAPS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { $, find } from '../page/dom.ts';
import type { Options } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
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

const FOES: readonly Choice[] = [1, 2, 3, 4, 5].map((n) => [n, n]);
const SIDES: readonly Choice[] = [
  ['ffa', 'Everyone for themselves'],
  ['ally', 'One ally joins you'],
  ['one', 'All against you'],
];

export function drawSetup(g: Game): void {
  const o = g.options;
  const menu = $('#menu');
  const pick = (name: string, id: keyof Options, choices: readonly Choice[]) =>
    `<label>${name}${dropdown('o', id, o[id], choices)}</label>`;
  theme(o.faction);
  const keep = menu.scrollTop;
  menu.innerHTML = `<div class="setup"><h2>Choose your banner ${btn('title', 'Back')}</h2><div class="facs">${Object.values(
    FACTIONS,
  )
    .map((f) => banner(f, f.id === o.faction))
    .join('')}</div>
  ${lore(o.faction)}
  <div class="opts"><canvas width="600" height="300"></canvas>${pick('Map', 'map', MAP_CHOICES)}<small>${MAPS[o.map].desc}</small>${pick('Map size', 'size', SIZE_CHOICES)}<small>${MAP_SIZES[o.size].desc}</small>${pick('Opponents', 'foes', FOES)}${pick('Difficulty', 'diff', LEVEL_CHOICES)}${
    o.foes > 1 ? pick('Sides', 'teams', SIDES) : ''
  }${pick('Start', 'start', START_CHOICES)}${pick('Speed', 'speed', SPEED_CHOICES)}${btn('go', 'March', 'go')}</div></div>`;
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
export function chooseOption(g: Game, id: string, value: string): void {
  const number = id === 'foes' || id === 'speed';
  Object.assign(g.options, { [id]: number ? Number(value) : value });
  drawSetup(g);
  find(`#menu [data-o=${id}]`)?.focus();
}
