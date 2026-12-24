// Wild animals.
import type { UnitId } from '@tyrants/sim';
import { biped } from '../creatures/biped.ts';
import { proto } from '../creatures/proto.ts';
import { NECK } from './looks.ts';
import type { Draw } from './scale.ts';
import { sized } from './scale.ts';

export const wild = {
  proto: sized('proto', proto),
  dryo: sized('dryo', (k) => {
    biped(k, {
      base: '#7d7a42',
      belly: '#ddd0a0',
      dark: '#3d3f1e',
      limb: '#6a6234',
      pat: 'bands',
      freq: 15,
      amt: 0.75,
      head: 'dryo',
      hs: 0.98,
      girth: 0.86,
      leg: 0.86,
      arm: 0.85,
      neck: NECK.ox,
      eye: '#d98a1c',
      look: 0.1,
    });
  }),
  pachy: sized('pachy', (k) => {
    biped(k, {
      base: '#77543c',
      belly: '#d3b58a',
      dark: '#a03d22',
      limb: '#5e4632',
      pat: 'spots',
      freq: 6.5,
      amt: 0.8,
      head: 'pachy',
      dome: '#d9a763',
      hs: 1.3,
      girth: 1.08,
      leg: 1.1,
      arm: 0.8,
      neck: NECK.ox,
      look: 0.32,
    });
  }),
  wildRaptor: sized('wildRaptor', (k) => {
    biped(k, {
      base: '#8a5030',
      belly: '#d8b98a',
      dark: '#2a1a14',
      limb: '#54402e',
      pat: 'bands',
      freq: 13,
      amt: 0.85,
      head: 'raptor',
      hs: 1.12,
      sickle: 1,
      arm: 1.1,
      neck: NECK.raptor,
    });
  }),
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;
