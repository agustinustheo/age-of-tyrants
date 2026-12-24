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
import { NECK, REX } from './looks.ts';
import type { Draw } from './scale.ts';
import { mounted, SIZE, sized } from './scale.ts';

export const riders = {
  flanker: mounted(
    'flanker',
    -0.04,
    {
      base: '#d6cab0',
      belly: '#f6f0e0',
      dark: '#4d3a28',
      back: '#a08a68',
      limb: '#6e5b45',
      face: '#a83226',
      faceAt: 1.3,
      pat: 'bands',
      freq: 14,
      amt: 0.8,
      head: 'raptor',
      hs: 1.24,
      sickle: 1,
      arm: 1.15,
      neck: NECK.raptor,
      eye: '#ffb01c',
      tack: {},
    },
    { weapon: 'sabre', helm: 'horn', cape: true, tunic: '#d6c8a4', beard: '#2a1c12' },
  ),
  duneRunner: mounted(
    'duneRunner',
    -0.04,
    {
      base: '#c08a48',
      belly: '#f0dcae',
      dark: '#6e4522',
      limb: '#8a6238',
      pat: 'saddle',
      amt: 0.75,
      head: 'ostrich',
      hs: 1.15,
      girth: 0.9,
      leg: 0.84,
      arm: 0.85,
      neck: NECK.ostrich,
      tack: {},
    },
    { weapon: 'bow', tunic: '#e4d8ba', hood: '#e9dfc6', helm: 'none', cape: true },
  ),
  royalGuard: mounted(
    'royalGuard',
    -0.04,
    {
      base: '#6d8a45',
      belly: '#dccf92',
      dark: '#1d2f1b',
      back: '#3d5a30',
      limb: '#55693c',
      pat: 'bands',
      freq: 11,
      amt: 0.75,
      mottle: 0.8,
      head: 'allo',
      brow: '#8a3324',
      hs: 1.12,
      girth: 1.14,
      leg: 1.2,
      arm: 1.05,
      claws: 0.09,
      neck: NECK.allo,
      tack: { collar: '#c39a45', drop: 0.3, len: 0.3 },
    },
    {
      armour: '#c39a45',
      helm: 'great',
      helmC: '#cfa84c',
      weapon: 'lance',
      len: 1.25,
      pennant: 1,
      cape: true,
    },
  ),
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
  frostclaw: mounted(
    'frostclaw',
    -0.06,
    {
      base: '#ccd3d4',
      belly: '#f6f6f0',
      dark: '#4e6170',
      back: '#8ea0ac',
      limb: '#5d5a58',
      face: '#8f3a30',
      faceAt: 0.99,
      pat: 'bands',
      freq: 11,
      amt: 0.75,
      head: 'ostrich',
      beak: '#2f2a28',
      hs: 1.55,
      girth: 1.16,
      barrel: 1.06,
      leg: 1.2,
      arm: 1.5,
      claws: 0.24,
      clawC: '#8a7a62',
      tail: 0.84,
      neck: NECK.long,
      tack: { c: '#7a6246', m: M.FUR, trim: '#d8cdb4', trimM: M.FUR },
    },
    { weapon: 'halberd', helm: 'horn', beard: '#d9d2c0', cape: true, tunic: '#5a4a38' },
  ),
  riverReaper: mounted(
    'riverReaper',
    0.24,
    {
      base: '#5c7468',
      belly: '#d6cca0',
      dark: '#15211d',
      back: '#31463f',
      limb: '#465950',
      pat: 'bands',
      freq: 9,
      amt: 0.7,
      mottle: 0.9,
      head: 'spino',
      hs: 1.3,
      girth: 1.28,
      leg: 1.34,
      arm: 1.2,
      claws: 0.13,
      neck: NECK.river,
      cell: 0.037,
      look: 0.05,
      eye: '#ff8a20',
      tack: { len: 0.2, z: 0.24, rs: 0.82 },
    },
    { armour: '#76828a', helm: 'great', weapon: 'lance', len: 1.3, pennant: 1 },
    (k, r) => {
      fin(k, r.S);
    },
  ),
  jadeCrest: mounted(
    'jadeCrest',
    -0.04,
    {
      base: '#558a6c',
      belly: '#ded7a8',
      dark: '#16302a',
      back: '#2f5a49',
      limb: '#4a6050',
      face: '#b9c4b4',
      faceAt: 1.3,
      pat: 'bands',
      freq: 12,
      amt: 0.8,
      head: 'raptor',
      hs: 1.24,
      sickle: 1,
      arm: 1.15,
      neck: NECK.raptor,
      eye: '#f0a020',
      crest: '#b5442e',
      tack: { collar: '#b5442e', trim: '#d3a13a' },
    },
    { armour: '#2f4a42', helm: 'kabuto', helmC: '#33443e', weapon: 'sabre', cape: false },
  ),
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
    g.mark('').at(
      0.36,
      0,
      0.02,
      (k) =>
        biped(k, {
          base: '#46543f',
          belly: '#a3a27a',
          dark: '#1b231c',
          limb: '#39422f',
          pat: 'bands',
          freq: 12,
          amt: 0.8,
          head: 'raptor',
          hs: 1.12,
          sickle: 1,
          girth: 0.94,
          neck: NECK.raptor,
          eye: '#ffb020',
        }),
      { s: SIZE.raptorPet },
    );
  },
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;
