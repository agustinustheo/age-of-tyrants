// Pieces that several panels share.
import type { Cost, Fighter, Player, UnitStats, World } from '@tyrants/sim';
import { FACTIONS } from '@tyrants/sim';
import type { Glyph } from '../page/glyphs.ts';
import { svg } from '../page/glyphs.ts';
import { buildingIcon, unitIcon } from '../view/sprites/icons.ts';
import { lookOf } from '../view/stages.ts';
import { modelFor } from '../view/women.ts';
import { ORDER, symbol } from './resources.ts';

/** A unit or building as the panels show it. */
export const portrait = (w: World, e: Fighter): string => {
  const p = w.players[e.owner];
  return e.k === 'u'
    ? unitIcon(modelFor(lookOf(p, e.type), e.id), p.color)
    : buildingIcon(e.type, p.color, FACTIONS[p.faction].style);
};

const tenth = (v: number): number => Math.round(v * 10) / 10;
const stat = (i: Glyph, v: string | number, tip: string): string =>
  `<span data-tip="${tip}">${svg(i)}${v}</span>`;
/** The numbers of a unit or building. The panel shows its hit points on their own, and how far it sees. */
export function statsLine(
  d: Pick<UnitStats, 'hp' | 'mAr' | 'pAr'> &
    Partial<Pick<UnitStats, 'atk' | 'volley' | 'range' | 'speed' | 'los'>>,
  panel = false,
): string {
  const parts = [
    panel ? '' : stat('heart', d.hp, 'Hit points'),
    d.atk ? stat('sword', d.atk + (d.volley ? ` ×${d.volley}` : ''), 'Attack') : '',
    stat('shield', `${d.mAr}/${d.pAr}`, 'Melee and pierce armour'),
    d.range ? stat('bow', tenth(d.range), 'Range') : '',
    d.speed ? stat('boot', tenth(d.speed), 'Speed') : '',
    d.los && panel ? stat('eye', tenth(d.los), 'Sight') : '',
  ];
  return `<div class="stats">${parts.join('')}</div>`;
}

/** A price, with what the player cannot pay marked. */
export const costLine = (c: Cost | undefined, p: Player | undefined): string =>
  c && Object.keys(c).length
    ? `<div class="cost">${ORDER.filter((k) => c[k])
        .map(
          (k) =>
            `<span class="${p && p.res[k] < (c[k] ?? 0) ? 'no' : ''}">${symbol(k)}${c[k]}</span>`,
        )
        .join('')}</div>`
    : '';

/** Writes HTML into an element only when it differs from what is there. */
export class Slate {
  private last: string | null = null;
  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  write(html: string): void {
    if (html !== this.last) {
      this.last = html;
      this.el.innerHTML = html;
    }
  }
}
