// What the selected units and buildings can do: the 15 buttons of the command grid.
import type {
  Building,
  Command,
  Cost,
  FormationId,
  Player,
  StanceId,
  Unit,
  UnitId,
} from '@tyrants/sim';
import {
  BUILD_MENU,
  BUILDINGS,
  FACTIONS,
  FORMATIONS,
  RES,
  STANCES,
  UNITS,
  unlockedUnits,
} from '@tyrants/sim';
import type { SoundName } from '../audio/effects.ts';
import { play } from '../audio/play.ts';
import type { Battle } from '../game/game.ts';
import { destroy, keepTraining, reform, ringBell, saveForAge, unload } from '../game/orders.ts';
import { svg } from '../page/glyphs.ts';
import { buildingIcon, unitIcon } from '../view/sprites/icons.ts';
import { lookAfter, lookOf } from '../view/stages.ts';
import type { BuildPage } from './hud.ts';
import { symbol } from './resources.ts';

export interface Slot {
  name: string;
  text: string;
  /** A drawn symbol, or a picture. */
  icon?: string;
  picture?: string;
  cost?: Cost;
  /** Why it cannot be done now. */
  why?: string | null;
  /** It is chosen now. */
  on?: boolean;
  /** In the corner: how many. */
  badge?: string | number;
  /** The key, when it is not the one of its place. */
  key?: string;
  /** The unit it trains, for the numbers in the tooltip. */
  unit?: UnitId;
  /** It is trained again and again. */
  again?: boolean;
  /** One more line about it, in the tooltip. */
  more?: string;
  run(shift: boolean): unknown;
  /** What the right button does, or a finger that stays. */
  hold?(): void;
}
export type Slots = (Slot | null)[];
/** The keys of the grid. W A S D scroll the map. */
export const KEYS: readonly string[] = [
  'Q',
  'Y',
  'E',
  'R',
  'T',
  'J',
  'K',
  'L',
  'F',
  'G',
  'Z',
  'X',
  'C',
  'V',
  'B',
];

/** Gives an order that may be refused, and plays a sound for it. */
function attempt(g: Battle, c: Command, sound: SoundName): void {
  const why = g.cmd(c);
  if (typeof why === 'string') {
    g.say(why, 'no');
  } else {
    play(sound);
  }
}

export function commandsOf(g: Battle): Slots {
  const out: Slots = Array(15).fill(null);
  const es = [...g.sel].flatMap((i) => g.w.get(i) ?? []);
  const p = g.w.players[g.me];
  const first = es[0];
  if (!first || first.owner !== g.me || p.dead) {
    return out;
  }
  if (first.k === 'u') {
    const us = es.filter((e) => e.k === 'u');
    if (g.ui.page) {
      buildingPage(g, p, g.ui.page, out);
    } else {
      unitCommands(g, us, out);
      out[14] = removeButton(g, 'Dismiss', es.length);
    }
  } else if (first.k === 'b') {
    if (first.done) {
      const same = es.filter((e) => e.k === 'b' && e.type === first.type && e.done);
      buildingCommands(g, p, first, same as Building[], out);
    }
    out[14] = removeButton(g, 'Demolish', es.length);
  }
  return out;
}

const removeButton = (g: Battle, name: string, n: number): Slot => ({
  icon: svg('trash'),
  name,
  key: 'Del',
  text:
    n > 1
      ? 'Removes the first of the selection for good. Hold Shift to remove them all.'
      : 'Removes it for good.',
  run: (all) => destroy(g, all),
});

/** The buildings a villager can put up. */
function buildingPage(g: Battle, p: Player, page: BuildPage, out: Slots): void {
  BUILD_MENU[page].forEach((t, i) => {
    out[i] = {
      picture: buildingIcon(t, p.color, FACTIONS[p.faction].style),
      name: BUILDINGS[t].name,
      cost: g.w.bCost(p, t),
      text: BUILDINGS[t].desc,
      why: g.w.bldOk(p, t),
      on: g.mode?.t === 'build' && g.mode.type === t,
      run: () => g.setMode({ t: 'build', type: t, rot: 0, from: null }),
    };
  });
  out[14] = {
    icon: svg('back'),
    name: 'Back',
    text: '',
    run: () => {
      g.ui.page = null;
      g.setMode(null);
    },
  };
}

function unitCommands(g: Battle, us: Unit[], out: Slots): void {
  const { w } = g;
  const vill = us.some((u) => u.type === 'villager');
  const mil = us.some((u) => u.type !== 'villager');
  const cargo = us.filter((u) => w.cargo(u).length);
  const open = (page: BuildPage) => () => {
    g.ui.page = page;
  };
  const eco: Slot = {
    icon: svg('eco'),
    name: 'Economy and town',
    text: 'Houses, camps, farms, docks, markets and more.',
    run: open('eco'),
  };
  if (mil) {
    out[3] = {
      icon: svg('attack'),
      name: 'Attack-move',
      text: 'Advance to a point and fight everything on the way.',
      on: g.mode?.t === 'amove',
      run: () => g.setMode({ t: 'amove' }),
    };
    out[0] = {
      icon: svg('patrol'),
      name: 'Patrol',
      text: 'March back and forth between here and a point.',
      on: g.mode?.t === 'patrol',
      run: () => g.setMode({ t: 'patrol' }),
    };
    if (vill) {
      out[2] = eco;
    }
  } else {
    out[0] = eco;
    out[1] = {
      icon: svg('mil'),
      name: 'Military buildings',
      text: 'Barracks, ranges, pens, aeries, walls and castles.',
      run: open('mil'),
    };
  }
  if (cargo.length) {
    out[1] = {
      icon: svg('eject'),
      name: 'Unload',
      text: 'Land everyone on board, here or at a point you right-click on the shore.',
      run: () => {
        for (const u of cargo) {
          unload(g, u);
        }
      },
    };
  }
  out[4] = {
    icon: svg('garrison'),
    name: 'Garrison',
    text: 'Enter a town center, tower, castle or transport. Everyone inside a building adds arrows.',
    on: g.mode?.t === 'garrison',
    run: () => g.setMode({ t: 'garrison' }),
  };
  out[9] = {
    icon: svg('stop'),
    name: 'Stop',
    text: 'Drop all orders.',
    run: () => {
      g.cmd(['stop', [...g.sel]]);
      play('order');
    },
  };
  if (mil) {
    (Object.keys(STANCES) as StanceId[]).forEach((s, i) => {
      out[5 + i] = {
        icon: svg(s),
        name: STANCES[s].name,
        text: STANCES[s].desc,
        on: us.every((u) => u.stance === s),
        run: () => g.cmd(['stance', us.map((u) => u.id), s]),
      };
    });
  }
  if (us.length > 1) {
    (Object.keys(FORMATIONS) as FormationId[]).forEach((f, i) => {
      out[10 + i] = {
        icon: svg(f),
        name: `${FORMATIONS[f].name} formation`,
        text: FORMATIONS[f].desc,
        on: g.form === f,
        run: () => {
          g.form = f;
          reform(g, us);
        },
      };
    });
  }
}

/** `same` are the finished buildings of this kind in the selection: they share the work of training. */
function buildingCommands(g: Battle, p: Player, b: Building, same: Building[], out: Slots): void {
  let n = 0;
  for (const t of unlockedUnits(p.faction, b.type)) {
    const again = same.every((e) => e.rep === t);
    out[n++] = {
      picture: unitIcon(lookOf(p, t), p.color),
      name: p.us[t].name,
      cost: p.us[t].cost,
      text: UNITS[t].desc,
      unit: t,
      why: g.w.unitOk(p, t),
      badge: same.reduce((s, e) => s + e.q.filter((q) => q.id === t).length, 0) || '',
      again: same.some((e) => e.rep === t),
      more: again ? 'Right-click: stop repeating.' : 'Right-click: keep training.',
      run: (shift) => attempt(g, ['train', same.map((e) => e.id), t, shift ? 5 : 1], 'click'),
      hold: () => keepTraining(g, same, t, !again),
    };
  }
  n = n > 5 ? n : n ? 5 : 0;
  if (b.type === 'market') {
    trade(g, p, out);
    n = 10;
  }
  for (const t of g.w.techsAt(p, b.type)) {
    if (n < 14 && !g.w.researching(p, t.id)) {
      const cost = g.w.tCost(p, t.id);
      const saves = !!t.ageUp && !!p.plan?.save;
      const early = !!t.ageUp && !g.w.can(p, cost);
      const look = lookAfter(t);
      out[n++] = {
        ...(look
          ? { picture: unitIcon(look, p.color), badge: '▲' }
          : { icon: svg(t.icon ?? 'star') }),
        name: t.name,
        cost,
        text: t.desc,
        why: g.w.techOk(p, t.id),
        on: saves,
        ...(early && {
          more: saves
            ? 'You are saving for it: repeat training leaves its price alone. Click to stop saving.'
            : 'Click to save for it: repeat training then leaves its price alone.',
        }),
        run: () => (early ? saveForAge(g, !saves) : attempt(g, ['research', b.id, t.id], 'click')),
      };
    }
  }
  if (b.type === 'tc') {
    out[13] = {
      icon: svg('bell'),
      name: 'Town bell',
      key: 'V',
      text: 'Send all villagers to shelter. Ring again to send them back to work.',
      run: () => ringBell(g),
    };
  }
  if (b.gar.length) {
    out[12] = {
      icon: svg('eject'),
      name: 'Empty the building',
      text: 'Send everyone outside.',
      badge: b.gar.length,
      run: () => g.cmd(['eject', b.id]),
    };
  }
}

function trade(g: Battle, p: Player, out: Slots): void {
  const fee = Math.max(0.05, p.m.fee);
  (['f', 'w', 's'] as const).forEach((k, i) => {
    const price = p.market[k];
    const what = RES[k].toLowerCase();
    const deal = (buy: boolean) => () => attempt(g, ['trade', k, buy], 'coin');
    out[i] = {
      icon: symbol(k),
      name: `Buy 100 ${what}`,
      cost: { g: Math.round(price * (1 + fee)) },
      text: 'Prices rise as you buy.',
      badge: '+',
      run: deal(true),
    };
    out[5 + i] = {
      icon: symbol(k),
      name: `Sell 100 ${what} for ${Math.round(price * (1 - fee))} gold`,
      cost: { [k]: 100 },
      text: 'Prices fall as you sell.',
      badge: '−',
      run: deal(false),
    };
  });
}
