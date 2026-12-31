// Mounts and riders after an upgrade of their line: the first one is 2, as in `flanker2`. names.ts says which upgrade that is.
import { biped } from '../creatures/biped.ts';
import { brachio } from '../creatures/brachio.ts';
import { stego } from '../creatures/stego.ts';
import { trike } from '../creatures/trike.ts';
import { GOLD, WHITE } from '../people/colours.ts';
import { human } from '../people/human.ts';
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
import { M } from '../shape/channels.ts';

const HARDENED = '#6b4022';
const BLACK_STEEL = '#3a3f49';

export const upgraded = {
  // Outrider: boiled leather with bronze edges
  flanker2: mounted(
    'flanker',
    -0.04,
    {
      ...FLANKER,
      tack: { drop: 0.2, len: 0.29 },
      barding: {
        c: HARDENED,
        m: M.PLAIN,
        trim: '#c08a3a',
        neck: 4,
        chest: 3,
        round: 1.6,
        studs: 0.014,
        face: { plume: 0.13 },
      },
    },
    { armour: '#8f959b', helm: 'spike', weapon: 'sabre', cape: true },
  ),
  // Night Talon: a black raptor in blackened steel
  flanker3: mounted(
    'flanker',
    -0.04,
    {
      ...FLANKER,
      base: '#4a4f5c',
      belly: '#a9a7a4',
      dark: '#14161d',
      back: '#262a35',
      limb: '#30333c',
      face: '#a83226',
      eye: '#ffd21c',
      tack: { drop: 0.26, len: 0.32, trim: '#d3a13a' },
      barding: {
        c: '#6d7480',
        trim: GOLD,
        neck: 6,
        chest: 4,
        rump: 4,
        round: 2.1,
        reach: 0.9,
        spikes: 0.075,
        spikeC: '#c9ced4',
        face: { spike: 0.12, plume: 0.17 },
      },
    },
    {
      armour: BLACK_STEEL,
      helm: 'great',
      helmC: BLACK_STEEL,
      weapon: 'sabre',
      plume: true,
      cape: true,
    },
  ),
  duneRunner2: mounted(
    'duneRunner',
    -0.04,
    {
      ...DUNE_RUNNER,
      tack: { drop: 0.22, len: 0.3, collar: '#c39a45' },
      barding: {
        c: '#3f5a63',
        trim: '#e0b45a',
        neck: 5,
        chest: 3,
        rump: 3,
        reach: 0.7,
        round: 1.8,
        face: { plume: 0.16 },
      },
    },
    { weapon: 'bow', armour: '#b98a3f', dress: 'lamellar', helm: 'spike', helmC: GOLD, cape: true },
  ),
  royalGuard2: mounted(
    'royalGuard',
    -0.04,
    {
      ...ROYAL_GUARD,
      tack: { collar: '#c39a45', drop: 0.36, len: 0.36 },
      barding: {
        c: '#dfe4ea',
        trim: GOLD,
        neck: 4,
        chest: 3,
        rump: 3,
        round: 2.3,
        spikes: 0.09,
        spikeC: GOLD,
        face: { spike: 0.14, plume: 0.2 },
      },
    },
    {
      armour: '#e0b650',
      helm: 'great',
      helmC: '#f0cf72',
      weapon: 'lance',
      len: 1.4,
      pennant: 1,
      plume: true,
      cape: true,
    },
  ),
  // Gatecrusher and Bonecaster
  breacher2: sized('breacher', (g, p) => trike(g, p, true)),
  spinethrower2: sized('spinethrower', (g, p) => stego(g, p, true)),

  // the elite of each faction
  tyrantRider2: mounted(
    'tyrantRider',
    -0.06,
    {
      ...REX,
      tack: { len: 0.3, drop: 0.24, trim: GOLD, rs: 0.7 },
      barding: {
        c: '#9aa1a8',
        trim: GOLD,
        neck: 4,
        chest: 3,
        rump: 4,
        reach: 0.75,
        round: 2.1,
        spikes: 0.12,
        spikeC: '#e4e8ec',
        studs: 0.02,
        face: { spike: 0.17 },
      },
    },
    {
      armour: '#c3c9ce',
      helm: 'great',
      helmC: '#ecd08a',
      weapon: 'lance',
      len: 1.6,
      pennant: 1,
      plume: true,
      cape: true,
    },
    (k, r) => {
      const t = r.S.top(-0.24);
      for (const s of [1, -1]) {
        k.rod([s * 0.1, t - 0.05, -0.46], [s * 0.24, t + 1.3, -0.54], 0.014, {
          c: GOLD,
          m: M.METAL,
          bob: 0.07,
        });
        k.flag(s * 0.24, t + 1.28, -0.54, 0.56, 0.28);
      }
    },
  ),
  shadeAgent2: (g) => {
    g.at(-0.12, 0, 0, (k) =>
      human(k, {
        armour: '#3b3f49',
        dress: 'mail',
        hood: '#15161b',
        helm: 'none',
        weapon: 'bow',
        legs: '#1c1a1c',
        cape: true,
      }),
    );
    g.mark('').at(
      0.36,
      0,
      0.02,
      (k) =>
        biped(k, {
          ...SHADE_RAPTOR,
          base: '#2f3138',
          belly: '#7f7f86',
          dark: '#0f1014',
          back: '#1b1d23',
          limb: '#26282f',
          eye: '#8dff6a',
          barding: {
            c: WHITE,
            m: M.CLOTH,
            trim: '#8a919a',
            team: 1,
            neck: 3,
            chest: 2,
            rump: 3,
            round: 1.8,
            spikes: 0.1,
            spikeC: '#c9ced4',
            face: { c: '#8a919a', m: M.METAL, team: 0, trim: '#c9ced4' },
          },
        }),
      { s: SIZE.raptorPet },
    );
  },
  siegeWarden2: sized('siegeWarden', (g, p) => brachio(g, p, true)),
  boneTyrant2: sized('boneTyrant', (g, p) => bones(g, p, true)),
  frostclaw2: mounted(
    'frostclaw',
    -0.06,
    {
      ...FROSTCLAW,
      face: '#2f4a6b',
      claws: 0.3,
      clawC: '#b9e2f4',
      barding: {
        c: '#8fb0c6',
        trim: '#e8eef2',
        neck: 6,
        chest: 3,
        rump: 3,
        round: 1.8,
        reach: 0.75,
        spikes: 0.13,
        spikeC: '#cfeefb',
        face: { spike: 0.1 },
      },
    },
    {
      weapon: 'halberd',
      helm: 'horn',
      helmC: '#b9cbd8',
      beard: '#e6e0d2',
      cape: true,
      armour: '#8fa6b8',
      dress: 'mail',
      plume: 0.18,
    },
  ),
  riverReaper2: mounted(
    'riverReaper',
    0.24,
    {
      ...RIVER_REAPER,
      base: '#3f5f68',
      dark: '#0d181c',
      back: '#1e363f',
      limb: '#30484f',
      barding: {
        c: '#b8863c',
        trim: '#f0d9a0',
        neck: 5,
        chest: 3,
        round: 1.7,
        reach: 0.85,
        studs: 0.02,
        face: { nose: 0.22 },
      },
    },
    {
      armour: '#c39a45',
      helm: 'great',
      helmC: '#ecd08a',
      weapon: 'lance',
      len: 1.3,
      pennant: 1,
      plume: true,
    },
    (k, r) => {
      fin(k, r.S, true);
    },
  ),
  jadeCrest2: mounted(
    'jadeCrest',
    -0.04,
    {
      ...JADE_CREST,
      crest: '#e0b045',
      tack: { trim: '#d3a13a', drop: 0.24, len: 0.31, collar: '#d3a13a' },
      barding: {
        c: '#7c1f1a',
        trim: GOLD,
        neck: 5,
        chest: 4,
        rump: 4,
        round: 2.1,
        face: false,
      },
    },
    {
      armour: '#7c1f1a',
      helm: 'kabuto',
      helmC: '#d3a13a',
      weapon: 'sabre',
      cape: false,
    },
    (k, r) => {
      const t = r.S.top(-0.2);
      k.rod([0, t + 0.1, -0.24], [0, t + 1.42, -0.36], 0.013, { c: '#2a1c12', bob: 0.06 });
      // turned, so that it shows from the side as well
      k.at(0, t + 1.4, -0.36, (n) => n.banner(0.16, 0, 0, 0.3, 0.62), { ry: 1.2, bob: 0.06 });
    },
  ),
} satisfies Record<string, Draw>;
