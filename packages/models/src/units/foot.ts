// People on foot.
import type { UnitId } from '@tyrants/sim';
import { carrier } from '../people/carrier.ts';
import { STEEL, WOOD } from '../people/colours.ts';
import { fisher } from '../people/fisher.ts';
import { COAT } from '../people/gown.ts';
import type { HumanOptions } from '../people/human.ts';
import { human } from '../people/human.ts';
import { skeleton } from '../people/skeleton.ts';
import type { Wears } from '../people/villagers.ts';
import { MAN, WOMAN } from '../people/villagers.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Draw } from './scale.ts';

/** A villager with every tool. The one in use is shown. */
function villager(g: Geo, who: Wears): void {
  human(g, { ...who, weapon: 'none' });
  const R = [A.ARM, -0.155, 0.6, 0];
  const L = [A.ARMB, 0.155, 0.6, 0];
  const h = [-0.2, 0.42, 0.13];
  g.mark('gear');
  g.rod([h[0], h[1] - 0.1, h[2]], [h[0], h[1] + 0.3, h[2] + 0.1], 0.013, { c: WOOD, a: R, v: 1 });
  g.box(h[0], h[1] + 0.22, h[2] + 0.15, 0.02, 0.1, 0.14, { c: STEEL, m: M.METAL, a: R, v: 1 });
  g.rod([h[0], h[1] - 0.1, h[2]], [h[0], h[1] + 0.3, h[2] + 0.1], 0.013, { c: WOOD, a: R, v: 2 });
  g.tube(
    [
      [h[0], h[1] + 0.2, h[2] - 0.06, 0.004, 0.004],
      [h[0], h[1] + 0.3, h[2] + 0.1, 0.02, 0.02],
      [h[0], h[1] + 0.24, h[2] + 0.28, 0.004, 0.004],
    ],
    { c: STEEL, m: M.METAL, s: 4, a: R, v: 2 },
  );
  g.rod([h[0], h[1] - 0.05, h[2]], [h[0], h[1] + 0.22, h[2] + 0.06], 0.013, {
    c: WOOD,
    a: R,
    v: 3,
  });
  g.box(h[0], h[1] + 0.18, h[2] + 0.07, 0.06, 0.07, 0.13, {
    c: '#6d6f72',
    m: M.METAL,
    a: R,
    v: 3,
  });
  g.cyl(0.25, 0.25, 0.12, 0.07, 0.095, 0.11, { c: '#b98d4b', m: M.THATCH, a: L, v: 4 });
  g.ball(0.25, 0.36, 0.12, 0.08, 0.045, 0.08, { c: '#a8324a', a: L, v: 4, k: 4 });
  g.rod([h[0], h[1] - 0.25, h[2] - 0.04], [h[0], h[1] + 0.4, h[2] + 0.1], 0.012, {
    c: WOOD,
    a: R,
    v: 5,
  });
  g.cone([h[0], h[1] + 0.38, h[2] + 0.1], [h[0], h[1] + 0.52, h[2] + 0.13], 0.022, {
    c: STEEL,
    m: M.METAL,
    a: R,
    v: 5,
  });
  g.mark('');
}

/** Throws javelins and carries more of them on the back. */
function skirmisher(g: Geo, who: HumanOptions): void {
  human(g, {
    dress: 'fur',
    weapon: 'javelin',
    shield: 'round',
    legs: '#6b5a48',
    ...who,
  });
  g.mark('pack');
  for (let i = 0; i < 3; i++) {
    const x = -0.12 + i * 0.1;
    g.rod([-0.05 + i * 0.04, 0.36, -0.125], [x, 0.84, -0.17], 0.009, { cell: 'wood' });
    g.cone([x, 0.83, -0.169], [x * 1.12, 0.94, -0.18], 0.017, { c: '#cdd2d6', m: M.METAL });
  }
  g.tube(
    [
      [-0.03, 0.36, -0.12, 0.045, 0.03],
      [0, 0.56, -0.135, 0.062, 0.034],
    ],
    { cell: 'jerkin', s: 9 },
  );
}
const ARCHER_WOMAN: HumanOptions = {
  legs: '#6b5638',
  woman: 1,
  cut: COAT,
  hair: '#9c6a34',
  plait: 'back',
};
const SKIRMISHER_WOMAN: HumanOptions = {
  helm: 'band',
  helmC: '#d9cfae',
  woman: 1,
  cut: COAT,
  hair: '#8f4218',
  plait: 'front',
};

export const foot = {
  villager: (g) => villager(g, MAN),
  // the same villager on the way home; view/units.ts picks one by what is carried
  haulBerries: (g) => carrier(g, 'berries'),
  haulGrain: (g) => carrier(g, 'grain'),
  haulMeat: (g) => carrier(g, 'meat'),
  haulWood: (g) => carrier(g, 'wood'),
  haulGold: (g) => carrier(g, 'gold'),
  haulStone: (g) => carrier(g, 'stone'),
  haulFish: (g) => carrier(g, 'fish'),
  fisher: (g) => fisher(g),
  // the swordsmen, from a coat of hides to gilded plate
  militia: (g) =>
    human(g, {
      dress: 'jerkin',
      helm: 'cap',
      weapon: 'sword',
      len: 0.36,
      shield: 'round',
      legs: '#6b5638',
    }),
  militia2: (g) =>
    human(g, {
      armour: '#7b7f85',
      helm: 'spike',
      weapon: 'sword',
      shield: 'kite',
      legs: '#5c4c38',
    }),
  militia3: (g) =>
    human(g, {
      armour: '#7b7f85',
      helm: 'great',
      weapon: 'sword',
      shield: 'kite',
      len: 0.5,
      cape: true,
    }),
  militia4: (g) =>
    human(g, {
      armour: '#d0a94e',
      helm: 'great',
      helmC: '#ecd08a',
      weapon: 'sword',
      shield: 'kite',
      len: 0.56,
      plume: true,
      cape: true,
    }),
  spearman: (g) =>
    human(g, {
      helm: 'kettle',
      weapon: 'spear',
      len: 1.0,
      shield: 'round',
      legs: '#5c4c38',
      face: 'beard',
    }),
  spearman2: (g) =>
    human(g, {
      armour: '#7b7f85',
      helm: 'kettle',
      weapon: 'spear',
      len: 1.3,
      shield: 'round',
      legs: '#5c4c38',
      face: 'beard',
    }),
  spearman3: (g) =>
    human(g, {
      armour: '#a9b0b7',
      dress: 'plate',
      helm: 'spike',
      helmC: '#c3c9ce',
      weapon: 'halberd',
      plume: 0.16,
      cape: true,
    }),
  archer: (g) =>
    human(g, { dress: 'jerkin', hood: '#5d7a48', helm: 'none', weapon: 'bow', legs: '#6b5638' }),
  archer2: (g) =>
    human(g, {
      armour: '#8a7a5c',
      helm: 'kettle',
      weapon: 'crossbow',
      legs: '#6b5638',
    }),
  archer3: (g) =>
    human(g, {
      armour: '#a9b0b7',
      dress: 'plate',
      helm: 'spike',
      helmC: '#c3c9ce',
      weapon: 'crossbow',
      plume: 0.16,
      cape: true,
    }),
  skirmisher: (g) => skirmisher(g, { helm: 'horn', face: 'beard' }),
  skirmisher2: (g) =>
    skirmisher(g, {
      dress: 'mail',
      armour: '#b08a48',
      helm: 'horn',
      helmC: '#d3a13a',
      face: 'beard',
      plume: 0.16,
    }),
  shaman: (g) => {
    human(g, {
      dress: 'robe',
      tunic: '#e9dfc4',
      hood: '#e2d5b2',
      helm: 'none',
      weapon: 'staff',
      beard: '#e4e0d4',
      cape: true,
    });
    g.ball(0, 0.3, 0.2, 0.05, 0.06, 0.05, { c: '#f0a030', m: M.GLOW, v: 6, k: 4 });
  },
  skeleton,
  // women: view/women.ts says who is one
  villagerWoman: (g) => villager(g, WOMAN),
  haulBerriesWoman: (g) => carrier(g, 'berries', WOMAN),
  haulGrainWoman: (g) => carrier(g, 'grain', WOMAN),
  haulMeatWoman: (g) => carrier(g, 'meat', WOMAN),
  haulWoodWoman: (g) => carrier(g, 'wood', WOMAN),
  haulGoldWoman: (g) => carrier(g, 'gold', WOMAN),
  haulStoneWoman: (g) => carrier(g, 'stone', WOMAN),
  haulFishWoman: (g) => carrier(g, 'fish', WOMAN),
  fisherWoman: (g) => fisher(g, WOMAN),
  archerWoman: (g) =>
    human(g, {
      ...ARCHER_WOMAN,
      dress: 'jerkin',
      helm: 'band',
      weapon: 'bow',
      mantle: '#5d7a48',
    }),
  archer2Woman: (g) =>
    human(g, {
      ...ARCHER_WOMAN,
      armour: '#8a7a5c',
      helm: 'kettle',
      weapon: 'crossbow',
    }),
  archer3Woman: (g) =>
    human(g, {
      ...ARCHER_WOMAN,
      armour: '#a9b0b7',
      dress: 'plate',
      helm: 'circlet',
      weapon: 'crossbow',
      plume: 0.16,
    }),
  skirmisherWoman: (g) => skirmisher(g, SKIRMISHER_WOMAN),
  skirmisher2Woman: (g) =>
    skirmisher(g, {
      ...SKIRMISHER_WOMAN,
      dress: 'mail',
      armour: '#b08a48',
      helm: 'circlet',
      helmC: '#d3a13a',
      plume: 0.16,
    }),
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;
