// Mounts and their riders.
import type { UnitId } from '@tyrants/sim';
import { ankylo } from '../creatures/ankylo.ts';
import { biped } from '../creatures/biped.ts';
import { brachio } from '../creatures/brachio.ts';
import { croc } from '../creatures/croc.ts';
import { plesio } from '../creatures/plesio.ts';
import { stego } from '../creatures/stego.ts';
import { trike } from '../creatures/trike.ts';
import { STEEL, WHITE, WOOD } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { M } from '../shape/channels.ts';
import { bones } from './bones.ts';
import { fin } from './gear.ts';
import {
  DUNE_RUNNER,
  FLANKER,
  FROSTCLAW,
  JADE_CREST,
  REX,
  RIVER_REAPER,
  ROYAL_GUARD,
  SHADE_RAPTOR,
} from './looks.ts';
import type { Draw } from './scale.ts';
import { mounted, SIZE, sized } from './scale.ts';

export const riders = {
  flanker: mounted('flanker', -0.04, FLANKER, {
    weapon: 'sabre',
    helm: 'horn',
    cape: true,
    tunic: '#d6c8a4',
    beard: '#2a1c12',
  }),
  duneRunner: mounted('duneRunner', -0.04, DUNE_RUNNER, {
    weapon: 'bow',
    tunic: '#e4d8ba',
    hood: '#e9dfc6',
    helm: 'none',
    cape: true,
  }),
  royalGuard: mounted('royalGuard', -0.04, ROYAL_GUARD, {
    armour: '#c39a45',
    helm: 'great',
    helmC: '#cfa84c',
    weapon: 'lance',
    len: 1.25,
    pennant: 1,
    cape: true,
  }),
  breacher: sized('breacher', trike),
  spinethrower: sized('spinethrower', stego),
  powderback: sized('powderback', ankylo),
  siegeWarden: sized('siegeWarden', brachio),
  marshRanger: sized('marshRanger', croc),
  tideRider: sized('tideRider', plesio),
  tyrantRider: mounted(
    'tyrantRider',
    -0.06,
    { ...REX, tack: { len: 0.25, drop: 0.16, trim: STEEL, rs: 0.7 } },
    { armour: '#8b9096', helm: 'great', weapon: 'lance', len: 1.5, pennant: 1, cape: true },
    (k, r) => {
      const t = r.S.top(-0.24);
      k.rod([0.1, t - 0.05, -0.46], [0.12, t + 1.3, -0.54], 0.014, { c: WOOD, bob: 0.07 });
      k.flag(0.12, t + 1.28, -0.54, 0.6, 0.28);
    },
  ),
  boneTyrant: sized('boneTyrant', bones),
  frostclaw: mounted('frostclaw', -0.06, FROSTCLAW, {
    weapon: 'halberd',
    helm: 'horn',
    beard: '#d9d2c0',
    cape: true,
    tunic: '#5a4a38',
  }),
  riverReaper: mounted(
    'riverReaper',
    0.24,
    RIVER_REAPER,
    { armour: '#76828a', helm: 'great', weapon: 'lance', len: 1.3, pennant: 1 },
    (k, r) => {
      fin(k, r.S);
    },
  ),
  jadeCrest: mounted('jadeCrest', -0.04, JADE_CREST, {
    armour: '#2f4a42',
    helm: 'kabuto',
    helmC: '#33443e',
    weapon: 'sabre',
    cape: false,
  }),
  shadeAgent: (g) => {
    g.at(-0.12, 0, 0, (k) =>
      human(k, {
        tunic: '#23242a',
        hood: '#1d1e24',
        helm: 'none',
        weapon: 'bow',
        legs: '#1c1a1c',
        cape: '#26272e',
      }),
    );
    g.at(-0.12, 0, 0, (k) =>
      k.mark('trunk').box(0, 0.5, 0.1, 0.2, 0.06, 0.02, { team: 1, c: WHITE, m: M.CLOTH }),
    );
    g.mark('').at(0.36, 0, 0.02, (k) => biped(k, { ...SHADE_RAPTOR }), { s: SIZE.raptorPet });
  },
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;
