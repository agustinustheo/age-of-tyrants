import { expect, test } from 'vitest';
import { Frames } from '../src/telemetry/frames.ts';

test('the usual pace and the slowest twentieth', () => {
  const f = new Frames();
  expect(f.summary()).toEqual({ fps: 0, fps_low: 0 });
  for (let i = 0; i < 90; i++) {
    f.add(16.7);
  }
  for (let i = 0; i < 10; i++) {
    f.add(100);
  }
  const { fps, fps_low } = f.summary();
  expect(fps).toBe(40);
  expect(fps_low).toBe(10);
});

test('a page that slept is not slow, and a new battle starts from nothing', () => {
  const f = new Frames();
  f.add(60_000);
  expect(f.total).toBe(0);
  f.add(20);
  f.clear();
  expect(f.summary().fps).toBe(0);
});
