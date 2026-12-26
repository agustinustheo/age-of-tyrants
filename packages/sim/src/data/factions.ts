import type { FactionId } from './ids.ts';
import { mapRecord } from './record.ts';
import type { FactionDef, FactionSource } from './types.ts';

const SOURCE: Record<FactionId, FactionSource> = {
  iron: {
    name: 'Iron Dominion',
    color: '#c62f1f',
    unique: 'tyrantRider',
    style: 'iron',
    motto: 'Black stone, red banners, and the largest jaws in the field.',
    perks: [
      'Infantry and mounts have +1 melee armour',
      'Barracks and Raptor Pens train 20% faster',
      'Heavy beasts, walls and gates have 20% more hit points',
    ],
    fx: [
      ['u', 'infantry', 'mAr', '+', 1],
      ['u', 'cavalry', 'mAr', '+', 1],
      ['p', 'trainBarracks', '*', 1.2],
      ['p', 'trainStable', '*', 1.2],
      ['u', 'heavy', 'hp', '*', 1.2],
      ['b', 'wall', 'hp', '*', 1.2],
      ['b', 'gate', 'hp', '*', 1.2],
    ],
    tech: [
      'Iron Hides',
      'Heavy beasts +3/+3 armour.',
      [
        ['u', 'heavy', 'mAr', '+', 3],
        ['u', 'heavy', 'pAr', '+', 3],
      ],
    ],
    ai: {
      cavalry: 3,
      infantry: 2,
      archer: 1,
      siege: 1,
      air: 0.6,
      best: [
        ['tyrantRider', 0.5],
        ['royalGuard', 0.5],
      ],
    },
  },
  emerald: {
    name: 'Emerald Collective',
    color: '#2f8f4e',
    unique: 'shadeAgent',
    style: 'emerald',
    motto: 'You do not find the forest. The forest finds you.',
    perks: [
      'Woodcutters work 25% faster',
      'Foot archers cost 15% less, and they and Skirmishers have +1 range',
      'Buildings cost 10% less wood',
    ],
    fx: [
      ['p', 'gw', '*', 1.25],
      ['u', 'archerUnit', 'cost', '*', 0.85],
      ['u', 'archerUnit', 'range', '+', 1],
      ['u', 'skirmisher', 'range', '+', 1],
      ['p', 'bldWood', '*', 0.9],
    ],
    tech: [
      'Canopy Volleys',
      'The whole archery range and Shade Agents fire 28% faster.',
      [['u', 'archer', 'rate', '*', 0.78]],
    ],
    ai: {
      archer: 4,
      cavalry: 1,
      infantry: 1,
      siege: 0.7,
      air: 0.7,
      best: [
        ['shadeAgent', 0.5],
        ['archer', 0.6],
      ],
    },
  },
  ivory: {
    name: 'Ivory Sultanate',
    color: '#17a79a',
    unique: 'siegeWarden',
    style: 'ivory',
    motto: 'The city walks when the Sultan walks.',
    perks: [
      'Gold miners work 10% faster',
      'Market fee is one third',
      'Dune Runners have 20% more hit points',
    ],
    fx: [
      ['p', 'gg', '*', 1.1],
      ['p', 'fee', '+', -0.2],
      ['u', 'duneRunner', 'hp', '*', 1.2],
    ],
    tech: [
      'Howdah Bastions',
      'Siege Wardens fire two more arrows.',
      [['u', 'siegeWarden', 'volley', '+', 2]],
    ],
    ai: {
      archer: 3,
      siege: 2,
      cavalry: 1,
      infantry: 1,
      air: 0.6,
      best: [
        ['siegeWarden', 0.3],
        ['duneRunner', 0.5],
      ],
    },
  },
  pale: {
    name: 'Pale Covenant',
    color: '#8d4fc4',
    unique: 'boneTyrant',
    style: 'pale',
    motto: 'Every battlefield is a recruiting ground.',
    perks: [
      'Slain enemies have a 20% chance to rise as Risen Bones',
      'Infantry cost 15% less',
      'Shamans convert 25% faster',
    ],
    fx: [
      ['p', 'raise', '+', 0.2],
      ['u', 'infantry', 'cost', '*', 0.85],
      ['p', 'convert', '*', 1.25],
    ],
    tech: [
      'Grave Pact',
      'The slain rise more often. Risen Bones +25 hit points, +4 attack.',
      [
        ['u', 'skeleton', 'hp', '+', 25],
        ['u', 'skeleton', 'atk', '+', 4],
        ['p', 'raise', '+', 0.15],
      ],
    ],
    ai: {
      infantry: 4,
      cavalry: 1.5,
      archer: 1,
      siege: 1,
      air: 0.5,
      best: [
        ['boneTyrant', 0.4],
        ['militia', 0.5],
      ],
    },
  },
  frost: {
    name: 'Frostfang Clans',
    color: '#5fb4e6',
    unique: 'frostclaw',
    style: 'frost',
    motto: 'Winter has teeth, and we ride them.',
    perks: [
      'Infantry have 20% more hit points',
      'Hunters and herders work 40% faster',
      'Militia line +1 attack',
    ],
    fx: [
      ['u', 'infantry', 'hp', '*', 1.2],
      ['p', 'ghunt', '*', 1.4],
      ['u', 'militia', 'atk', '+', 1],
    ],
    tech: [
      'Berserkergang',
      'All infantry heal by themselves, Frostclaws the fastest.',
      [
        ['u', 'infantry', 'regen', '+', 0.8],
        ['u', 'frostclaw', 'regen', '+', 1.2],
      ],
    ],
    ai: {
      infantry: 3,
      cavalry: 2,
      archer: 1,
      siege: 1,
      air: 0.5,
      best: [
        ['frostclaw', 0.5],
        ['militia', 0.5],
      ],
    },
  },
  sapphire: {
    name: 'Sapphire Armada',
    color: '#2c5fd0',
    unique: 'riverReaper',
    style: 'sapphire',
    motto: 'Where the river goes, the Armada has already been.',
    perks: [
      'Ships cost 20% less and have 20% more hit points',
      'Fishing boats work 40% faster',
      'Marsh Rangers and River Reapers cost 20% less and have 25% more hit points',
    ],
    fx: [
      ['u', 'ship', 'cost', '*', 0.8],
      ['u', 'ship', 'hp', '*', 1.2],
      ['p', 'gfish', '*', 1.4],
      ['u', 'amph', 'cost', '*', 0.8],
      ['u', 'amph', 'hp', '*', 1.25],
    ],
    tech: [
      'Tidal Harness',
      'Amphibious riders +4 attack and 15% faster.',
      [
        ['u', 'amph', 'atk', '+', 4],
        ['u', 'amph', 'speed', '*', 1.15],
      ],
    ],
    ai: {
      cavalry: 2,
      archer: 2,
      infantry: 1.5,
      siege: 1,
      air: 0.6,
      ship: 2,
      best: [
        ['riverReaper', 0.5],
        ['marshRanger', 0.5],
      ],
    },
  },
  jade: {
    name: 'Jade Dynasty',
    color: '#4fb286',
    unique: 'jadeCrest',
    style: 'jade',
    motto: 'One cut, ten thousand mornings of practice.',
    perks: ['Infantry attack 20% faster', 'Technologies cost 15% less', 'Farmers work 10% faster'],
    fx: [
      ['u', 'infantry', 'rate', '*', 0.82],
      ['p', 'techCost', '*', 0.85],
      ['p', 'gfarm', '*', 1.1],
    ],
    tech: [
      'Way of the Crest',
      'Crest Samurai +3 attack, infantry +2.',
      [
        ['u', 'jadeCrest', 'atk', '+', 3],
        ['u', 'infantry', 'atk', '+', 2],
      ],
    ],
    ai: {
      infantry: 3,
      cavalry: 2,
      archer: 1.5,
      siege: 1,
      air: 0.6,
      best: [
        ['jadeCrest', 0.5],
        ['militia', 0.5],
      ],
    },
  },
  sky: {
    name: 'Skybound Order',
    color: '#e08a26',
    unique: 'stormQuetzal',
    style: 'sky',
    motto: 'Bring powder. Bring goggles. Let go of the reins.',
    perks: ['Flyers cost 10% less', 'The Aerie trains 15% faster', 'Buildings see 2 tiles farther'],
    fx: [
      ['u', 'air', 'cost', '*', 0.9],
      ['p', 'trainAerie', '*', 1.15],
      ['b', '*', 'los', '+', 2],
    ],
    tech: [
      'Black Powder Rain',
      'Bombs +8 attack with a wider blast.',
      [
        ['u', 'bomber', 'atk', '+', 8],
        ['u', 'bomber', 'splash', '+', 0.5],
      ],
    ],
    ai: {
      air: 3.5,
      archer: 2,
      cavalry: 1,
      infantry: 1,
      siege: 0.5,
      best: [
        ['stormQuetzal', 0.35],
        ['skylancer', 0.4],
      ],
    },
  },
};

export const FACTIONS: Record<FactionId, FactionDef> = mapRecord(SOURCE, (f, id) => ({ ...f, id }));

export const LEADERS: Record<FactionId, string> = {
  iron: 'Lord Varric',
  emerald: 'Sylwen',
  ivory: 'Sultan Azhar',
  pale: 'Mother Ossuary',
  frost: 'Jarl Hroth',
  sapphire: 'Admiral Corvane',
  jade: 'Lord Takeda',
  sky: 'Captain Bramwell',
};

export const PLAYER_COLORS: readonly string[] = [
  '#c62f1f',
  '#2c5fd0',
  '#2f8f4e',
  '#e0b526',
  '#17a79a',
  '#8d4fc4',
  '#e08a26',
  '#5fb4e6',
];
