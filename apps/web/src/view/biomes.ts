// Ground colours and plants of each kind of land.
import type { NatureModel } from '@tyrants/models';
import type { Biome } from '@tyrants/sim';

export interface BiomeLook {
  /** Grass, in two shades. */
  g: string;
  g2: string;
  dirt: string;
  sand: string;
  forest: string;
  rock: string;
  deep: string;
  shal: string;
  /** Colours of grass tufts, and how many there are. */
  tuft: readonly [string, string, string];
  dens: number;
  trees: readonly NatureModel[];
}

export const BIOME: Record<Biome, BiomeLook> = {
  steppe: {
    g: '#657a37',
    g2: '#87893f',
    dirt: '#8f6c3e',
    sand: '#c4a468',
    forest: '#565a2b',
    rock: '#7b7263',
    deep: '#1c4a60',
    shal: '#4c8f92',
    tuft: ['#c9b24e', '#a9a040', '#8c9138'],
    dens: 1.1,
    trees: ['oak', 'oak', 'oak', 'redwood', 'fern'],
  },
  forest: {
    g: '#4f7030',
    g2: '#6d8839',
    dirt: '#7c6039',
    sand: '#bb9f6c',
    forest: '#3d4a24',
    rock: '#77756b',
    deep: '#16405a',
    shal: '#3c838e',
    tuft: ['#8fa345', '#6f8a38', '#b0a84c'],
    dens: 0.9,
    trees: ['oak', 'redwood', 'redwood', 'fern', 'oak'],
  },
  desert: {
    g: '#cda460',
    g2: '#dab672',
    dirt: '#b98549',
    sand: '#dcc188',
    forest: '#a5854a',
    rock: '#a87d50',
    deep: '#1a5670',
    shal: '#4fa5a4',
    tuft: ['#b9a04e', '#9c8f45', '#c9ad62'],
    dens: 0.22,
    trees: ['palm', 'palm', 'fern', 'palm', 'fern'],
  },
  snow: {
    g: '#d6e0e8',
    g2: '#bfced9',
    dirt: '#8f8a80',
    sand: '#aeb2ae',
    forest: '#a4b2b4',
    rock: '#6f7880',
    deep: '#1c3f5c',
    shal: '#6a9fb6',
    tuft: ['#a89f7a', '#c3bda0', '#8d8a6c'],
    dens: 0.25,
    trees: ['pine', 'pine', 'pine', 'pine', 'pine'],
  },
};
