// The tech tree of the player's faction.
import type { BuildingId, Player } from '@tyrants/sim';
import { AGES, BUILDINGS, FACTIONS, TECHS, UNITS, unlockedUnits } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { $, esc } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import { btn } from '../screens/parts.ts';
import { buildingIcon, unitIcon } from '../view/sprites/icons.ts';
import { lookAfter } from '../view/stages.ts';

const ROWS: readonly BuildingId[] = [
  'tc',
  'barracks',
  'range',
  'stable',
  'aerie',
  'siege',
  'dock',
  'castle',
  'shrine',
  'blacksmith',
  'university',
  'lumber',
  'mill',
  'mining',
  'market',
  'tower',
  'wall',
  'wonder',
];
type State = '' | 'done' | 'lock';

export function treeDialog(g: Game): string {
  const p = g.w?.players[g.me];
  const { name, perks } = FACTIONS[p?.faction ?? g.options.faction];
  const ages = AGES.map((a) => `<div><h4>${a}</h4></div>`).join('');
  return `<h2>${name}</h2><p style="margin-bottom:10px">${perks.join('. ')}.</p><div class="tt"><div></div>${ages}${ROWS.map((b) => row(g, p, b)).join('')}</div><p id="tt" style="min-height:2.700em;margin-top:8px">Point at a picture to read about it.</p><div class="row">${btn('shut', 'Close', 'go')}</div>`;
}

/** One building: itself, its units and its technologies, by age. Without a battle there is no player. */
function row(g: Game, p: Player | undefined, b: BuildingId): string {
  const faction = p?.faction ?? g.options.faction;
  const color = p?.color ?? FACTIONS[faction].color;
  const age = p?.age ?? -1;
  const built = !!g.w?.blds.some((e) => e.owner === g.me && e.type === b && e.done);
  const cells = AGES.map((_, a) => {
    const late: State = a > age ? 'lock' : '';
    const L: string[] = [];
    if (BUILDINGS[b].age === a || (b === 'tc' && a === 0)) {
      const picture = image(buildingIcon(b, color, FACTIONS[faction].style));
      L.push(cell(BUILDINGS[b], built ? 'done' : late, picture));
    }
    for (const u of unlockedUnits(faction, b)) {
      if (UNITS[u].age === a) {
        L.push(cell(UNITS[u], late, image(unitIcon(u, color))));
      }
    }
    for (const t of Object.values(TECHS)) {
      if (t.at === b && t.age === a && (!t.faction || t.faction === faction)) {
        const look = lookAfter(t);
        const picture = look ? image(unitIcon(look, color)) : svg(t.icon ?? 'star');
        L.push(cell(t, p?.techs.has(t.id) ? 'done' : late, picture));
      }
    }
    return `<div class="cell">${L.join('')}</div>`;
  });
  return `<div><h4>${BUILDINGS[b].name}</h4></div>${cells.join('')}`;
}

const image = (src: string): string => `<img alt="" src="${src}">`;
const cell = (d: { name: string; desc: string }, state: State, picture: string): string =>
  `<span class="c ${state}" data-tip="${d.name}" data-d="${esc(d.desc)}">${picture}</span>`;

/** Writes under the tree what the picture under the pointer is. */
export function explain(picture: HTMLElement | null): void {
  if (picture) {
    $('#tt').innerHTML = `<b>${esc(picture.dataset.tip)}.</b> ${esc(picture.dataset.d)}`;
  }
}
