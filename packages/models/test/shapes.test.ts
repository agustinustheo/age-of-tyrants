// The basic shapes face outwards, and the painted pictures match the recorded bytes.
import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { Geo, UNIT_MODELS, unitGeo } from '../src/index.ts';
import { paintLivery } from '../src/paint/livery.ts';
import { paintSkin } from '../src/paint/skin.ts';
import { broken, inverted } from './support/measure.ts';

const sha = (buf: Uint8Array, extra = ''): string => {
  const h = createHash('sha1').update(buf);
  if (extra) h.update(extra);
  return h.digest('hex').slice(0, 12);
};

const PAINT_HASHES: Record<string, string> = {
  livery: 'd9eca3221333',
  flanker: 'e49f15ac8bfa',
  duneRunner: '0657a8f0c0e1',
  royalGuard: 'd061d6c7005e',
  breacher: '11897d8eb4a9',
  spinethrower: 'd0fa8947a516',
  powderback: '33b4b4e6cb4c',
  siegeWarden: '9c306d8cfebe',
  marshRanger: '4a2248854489',
  tideRider: '7e8407713f7b',
  tyrantRider: '2b8e4ad8ac5e',
  frostclaw: '3b3ac0caf9ae',
  riverReaper: 'd654c8dba8b7',
  jadeCrest: 'fe72f0c2d528',
  shadeAgent: '4e53028b84d3',
  skyback: '6fa8053ebad5',
  skylancer: 'af879ed09c34',
  skybomber: '25e2978f9546',
  stormQuetzal: '27149e31d473',
  proto: '4efb25c40c3b',
  dryo: '90e0a52458df',
  pachy: 'e499bc6d69e3',
  wildRaptor: '45447c20f46b',
  breacher2: '6b37007548d6',
  duneRunner2: '0657a8f0c0e1',
  flanker2: 'e49f15ac8bfa',
  flanker3: '04049eec8236',
  frostclaw2: '390f9878ee61',
  jadeCrest2: 'db889dabaa09',
  riverReaper2: 'aa80382548b2',
  royalGuard2: 'd061d6c7005e',
  shadeAgent2: 'c13680b4153e',
  siegeWarden2: 'e66750c39ed0',
  skylancer2: 'de659c4709f0',
  spinethrower2: '0dc0e9fafcf7',
  stormQuetzal2: 'c3132b651a82',
  tyrantRider2: '2b8e4ad8ac5e',
};

const tube = (g: Geo, x: number, y: number, z: number) =>
  g.tube([
    [0, 0, 0, 0.2, 0.2],
    [x, y, z, 0.2, 0.2],
  ]);
const SHAPES: Record<string, (g: Geo) => unknown> = {
  box: (g) => g.box(0, 0, 0, 1, 1, 1),
  ball: (g) => g.ball(0, 0, 0, 1, 2, 1),
  'half a ball': (g) => g.ball(0, 0, 0, 1, 1, 1, { half: 1 }),
  cone: (g) => g.cyl(0, 0, 0, 1, 0, 1),
  cylinder: (g) => g.cyl(0, 0, 0, 1, 0.5, 1, { bot: 1 }),
  'tube forwards': (g) => tube(g, 0, 0, 1),
  'tube backwards': (g) => tube(g, 0, 0, -1),
  'tube up': (g) => tube(g, 0, 1, 0),
  'tube down': (g) => tube(g, 0, -1, 0),
  'tube to the right': (g) => tube(g, 1, 0, 0),
  'tube to the left': (g) => tube(g, -1, 0.2, 0),
  'turned box': (g) => g.at(0, 0, 0, (k) => k.box(0, 0, 0, 1, 1, 1), { ry: 1 }),
};
test.each(Object.keys(SHAPES))('%s', (name) => {
  const g = new Geo();
  SHAPES[name](g);
  const b = g.build();
  expect(inverted(b)).toBe(0);
  expect(broken(b)).toBe(0);
});

test('painted livery and skins stay byte-exact', () => {
  const got: Record<string, string> = { livery: sha(paintLivery().px) };
  for (const name of UNIT_MODELS) {
    const h = unitGeo(name).userData.hide;
    if (!h) continue;
    const s = paintSkin(h);
    got[name] = sha(s.px, JSON.stringify({ w: s.w, h: s.h, o: s.o, s: s.s, r: s.r }));
  }
  expect(got).toEqual(PAINT_HASHES);
});
