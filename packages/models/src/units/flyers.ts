// Those who fly.
import type { UnitId } from '@tyrants/sim';
import { ptero } from '../creatures/ptero.ts';
import { WOOD } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { M } from '../shape/channels.ts';
import { flyTack } from './gear.ts';
import type { Draw } from './scale.ts';
import { sized } from './scale.ts';

export const flyers = {
  skyback: sized('skyback', (g, p) => {
    ptero(g, {
      base: '#7a5634',
      wing: '#c9803a',
      tip: '#7a2a1c',
      crest: 1,
      span: 1.05,
      dress: flyTack,
    });
    g.at(
      0,
      -0.01,
      -0.02,
      (k) => human(k, { seated: 1, weapon: 'spear', len: 0.8, helm: 'horn', cape: true }),
      { s: p, rx: 0.25 },
    );
  }),
  skylancer: sized('skylancer', (g, p) => {
    ptero(g, {
      base: '#5c6066',
      belly: '#c4c0b0',
      wing: '#8a8672',
      tip: '#2f3a48',
      crest: 0.9,
      crestC: '#d3a13a',
      s: 1.12,
      span: 1.08,
      dress: flyTack,
    });
    g.at(
      0,
      0.015,
      -0.04,
      (k) =>
        human(k, {
          seated: 1,
          armour: '#8f959b',
          weapon: 'lance',
          len: 1.35,
          helm: 'great',
          cape: true,
          pennant: 1,
        }),
      { s: p, rx: 0.4 },
    );
  }),
  skybomber: sized('skybomber', (g, p) => {
    ptero(g, {
      base: '#6a5240',
      belly: '#d6c19a',
      wing: '#a8824f',
      tip: '#3f2c20',
      neck: 0.5,
      beak: 0.72,
      crest: 0.6,
      crestC: '#8a5a30',
      s: 1.5,
      span: 1.12,
      fur: 1,
      dress: flyTack,
    });
    g.at(
      0,
      0.07,
      0.0,
      (k) =>
        human(k, {
          still: 1,
          seated: 1,
          tunic: '#7a4526',
          helm: 'cap',
          goggles: 1,
          beard: '#8c857a',
          weapon: 'none',
        }),
      { s: p },
    );
    for (const [x, z] of [
      [0.22, -0.2],
      [-0.22, -0.2],
      [0.22, 0.05],
      [-0.22, 0.05],
    ]) {
      g.cyl(x, -0.22, z, 0.08, 0.08, 0.2, { c: '#55331a', m: M.WOOD, s: 7 });
    }
  }),
  stormQuetzal: sized('stormQuetzal', (g, p) => {
    ptero(g, {
      base: '#cfc4ae',
      belly: '#f0e6cc',
      dark: '#6d5a44',
      headC: '#b06a34',
      wing: '#c79a58',
      tip: '#3a2a22',
      neck: 0.72,
      beak: 0.95,
      crest: 0.45,
      s: 1.95,
      span: 1.12,
      fur: 1,
      dress: flyTack,
    });
    g.at(
      0,
      0.1,
      0.0,
      (k) =>
        human(k, {
          still: 1,
          seated: 1,
          armour: '#9a6a34',
          helm: 'cap',
          goggles: 1,
          beard: '#e6e0d2',
          weapon: 'none',
          cape: true,
        }),
      { s: p },
    );
    for (const s of [1, -1]) {
      for (const z of [-0.45, -0.2, 0.05]) {
        g.ball(s * 0.33, -0.22, z, 0.12, 0.12, 0.12, { c: '#232326', m: M.METAL, s: 7, k: 5 });
        g.rod([s * 0.33, -0.1, z], [s * 0.36, 0.02, z], 0.01, { c: '#ffb040', m: M.GLOW });
      }
    }
    g.rod([0, 0.3, -0.5], [0, 1.0, -0.7], 0.014, { c: WOOD });
    g.flag(0, 0.98, -0.7, 0.6, 0.26);
  }),
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;
