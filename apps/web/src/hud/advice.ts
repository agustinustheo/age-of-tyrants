// Goals for a first battle, one at a time.
import type { BuildingId } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import type { Workers } from './resources.ts';

/** A title, what to do, and whether it is done. */
type Goal = [title: string, text: string, done: boolean];

export class Advice {
  private readonly g: Battle;
  /** The goal on the screen, -1 for none. */
  private shown: number | null = null;

  constructor(g: Battle) {
    this.g = g;
  }

  reset(): void {
    this.shown = null;
  }

  refresh(workers: Workers): void {
    const { g } = this;
    const L = g.noAdvice ? [] : goals(g, workers);
    const i = L.findIndex((s) => !s[2]);
    if (i === this.shown) {
      return;
    }
    this.shown = i;
    const box = $('#advice');
    if (i < 0) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<div><h4>${L[i][0]}</h4><p>${L[i][1]}</p><button type="button" aria-label="Hide goals">${svg('close')}</button></div>`;
    $('button', box).onclick = () => {
      g.noAdvice = true;
      this.refresh(workers);
    };
  }
}

function goals(g: Battle, workers: Workers): Goal[] {
  const { w } = g;
  const p = w.players[g.me];
  const T = matchMedia('(pointer: coarse)').matches;
  const own = (t: BuildingId) => w.blds.some((b) => b.owner === g.me && b.type === t && b.done);
  const v = w.units.filter((u) => u.owner === g.me && u.type === 'villager').length;
  return [
    [
      'Your villagers work by themselves',
      `They gather what you need and help to build. ${T ? 'Tap' : 'Click'} the button on the map to choose what comes first. Your own orders always count more.`,
      !p.plan?.focus || w.time > 40,
    ],
    [
      'Put your villagers to work',
      T
        ? 'Hold and drag a box around them, then tap the berries, a herd animal or trees.'
        : 'Drag a box around them, then right-click the berries, a herd animal or trees.',
      Object.values(workers).reduce((a, b) => a + b, 0) >= 3 || w.time > 240,
    ],
    [
      'Build houses',
      T
        ? 'Select a villager, open the town page, choose the house, then tap the ground.'
        : 'Select a villager, press Q for the economy page, then Q again for a house.',
      own('house') || p.age > 0,
    ],
    [
      'Train more villagers',
      T
        ? 'Tap the Town Center, then hold the villager button: it keeps training them. Aim for ten.'
        : 'Select the Town Center and right-click the villager: it keeps training them. Aim for ten.',
      v >= 10 || p.age > 0,
    ],
    [
      'Build two camps',
      'A lumber camp beside trees and a mill beside berries or fish shorten every trip.',
      p.age > 0 || (own('mill') && own('lumber')),
    ],
    [
      'Reach the Feather Age',
      `Research it at the Town Center for 500 food. ${T ? 'Tap' : 'Click'} it early to save for it. It unlocks archers and flyers.`,
      p.age > 0,
    ],
    [
      'Raise an army',
      'Build a barracks, then an Aerie or Raptor Pens. Drag-select troops and pick a formation.',
      p.stat.trained - v > 8,
    ],
    [
      'Break your enemy',
      'Use attack-move to advance together. Bring breachers or bombers for walls.',
      w.time > 1500 || p.stat.kills > 25,
    ],
  ];
}
