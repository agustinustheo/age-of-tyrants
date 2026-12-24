// Compares models with test/fixtures/models.json. When you change how a model looks, record again: pnpm record > file
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { ModelGeometry } from '../../src/index.ts';
import type { Kind, Measure } from './measure.ts';
import { broken, measure } from './measure.ts';

const text = readFileSync(new URL('../fixtures/models.json', import.meta.url), 'utf8');
export const recorded: Record<Kind, Partial<Record<string, Measure>>> = JSON.parse(text);

export function matchesRecording(kind: Kind, name: string, make: () => ModelGeometry): void {
  test(`${kind} ${name}`, () => {
    const g = make();
    const now = measure(g);
    const then = recorded[kind][name];
    expect(broken(g), 'numbers that are not finite').toBe(0);
    expect(now.triangles).toBeGreaterThan(0);
    if (!then) {
      throw new Error(`${name} has no recording yet`);
    }
    expect(now.inverted, 'triangles that face the wrong way').toBeLessThanOrEqual(then.inverted);
    expect(now).toEqual(then);
  });
}
