// The basic shapes face outwards.
import { expect, test } from 'vitest';
import { Geo } from '../src/index.ts';
import { broken, inverted } from './support/measure.ts';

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
