// Those who fly.
import type { UnitId } from '@tyrants/sim';
import { ptero } from '../creatures/ptero.ts';
import { GOLD, WOOD } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import { flyArmour, flyTack } from './gear.ts';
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
  // Storm Lancer
  skylancer2: sized('skylancer', (g, p) => {
    ptero(g, {
      base: '#39455c',
      belly: '#b9bcc4',
      wing: '#4d648c',
      tip: '#e8c25a',
      crest: 0.9,
      crestC: '#f0cf72',
      s: 1.12,
      span: 1.08,
      dress: flyArmour('#c3c9ce', 0.28),
    });
    g.at(
      0,
      0.015,
      -0.04,
      (k) =>
        human(k, {
          seated: 1,
          armour: '#d0a94e',
          weapon: 'lance',
          len: 1.5,
          helm: 'great',
          helmC: '#ecd08a',
          cape: true,
          plume: true,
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
  stormQuetzal: sized('stormQuetzal', (g, p) => stormQuetzal(g, p)),
  stormQuetzal2: sized('stormQuetzal', (g, p) => stormQuetzal(g, p, true)),
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;

/** `elite`: slate wings, brass plates, and heavier bombs. */
function stormQuetzal(g: Geo, p: number, elite = false): void {
  ptero(g, {
    base: '#cfc4ae',
    belly: '#f0e6cc',
    dark: '#6d5a44',
    headC: '#b06a34',
    wing: '#c79a58',
    tip: '#3a2a22',
    ...(elite
      ? { base: '#6a6f7c', dark: '#23262e', headC: '#d08a2c', wing: '#56657e', tip: '#e9b64a' }
      : {}),
    neck: 0.72,
    beak: 0.95,
    crest: 0.45,
    s: 1.95,
    span: 1.12,
    fur: 1,
    dress: elite ? flyArmour('#c08a3a', 0.72) : flyTack,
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
        ...(elite ? { armour: '#c9ced4', plume: true } : {}),
      }),
    { s: p },
  );
  for (const s of [1, -1]) {
    for (const z of [-0.45, -0.2, 0.05]) {
      const r = elite ? 0.145 : 0.12;
      g.ball(s * 0.33, -0.22, z, r, r, r, {
        c: elite ? '#a87428' : '#232326',
        m: M.METAL,
        s: 7,
        k: 5,
      });
      g.rod([s * 0.33, -0.1, z], [s * 0.36, 0.02, z], 0.01, { c: '#ffb040', m: M.GLOW });
    }
  }
  g.rod([0, 0.3, -0.5], [0, 1.0, -0.7], 0.014, { c: WOOD });
  g.flag(0, 0.98, -0.7, 0.6, 0.26);
  if (elite) {
    for (const s of [1, -1]) {
      g.rod([s * 0.12, 0.26, -0.42], [s * 0.42, 0.78, -0.62], 0.012, { c: GOLD, m: M.METAL });
      g.flag(s * 0.42, 0.77, -0.62, 0.42, 0.2);
    }
  }
}
