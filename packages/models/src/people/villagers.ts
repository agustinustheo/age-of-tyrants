// What a villager wears at any work.
import { GOWN } from './gown.ts';
import type { HumanOptions } from './human.ts';

export type Wears = Pick<
  HumanOptions,
  'dress' | 'helm' | 'legs' | 'woman' | 'cut' | 'plait' | 'hair'
> & { legs: string };
export const MAN: Wears = { dress: 'work', helm: 'straw', legs: '#7a6248' };
export const WOMAN: Wears = {
  dress: 'work',
  helm: 'scarf',
  legs: '#5d4a3a',
  woman: 1,
  cut: GOWN,
  plait: 'front',
};
