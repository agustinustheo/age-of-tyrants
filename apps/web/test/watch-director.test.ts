import { expect, test } from 'vitest';
import type { Aim } from '../src/watch/crane.ts';
import { Crane, FASTEST, LEVELS, toPlane, zoomFor } from '../src/watch/crane.ts';
import { CUTS, Director, SHORTEST } from '../src/watch/director.ts';
import { Pacer, paceFor } from '../src/watch/pace.ts';
import type { Story } from '../src/watch/story.ts';

const DT = 1 / 30;
const story = (key: string, o: Partial<Story> = {}): Story => ({
  key,
  kind: 'work',
  x: 40,
  z: 40,
  r: 4,
  who: [1],
  score: 20,
  text: key,
  heat: 0,
  n: 1,
  ...o,
});
const fight = (key: string, score: number, o: Partial<Story> = {}): Story =>
  story(key, { kind: 'fight', heat: 2, n: 12, who: [1, 2], score, ...o });

/** Runs a director. The answer: when each shot began, and what it showed. */
function run(d: Director, seconds: number, stories: (t: number) => Story[]) {
  const shots: { t: number; key: string; who: number[] }[] = [];
  let n = 0;
  for (let t = 0; t < seconds; t += DT) {
    const shot = d.update(DT, stories(t));
    if (shot && shot.n !== n) {
      n = shot.n;
      shots.push({ t, key: shot.story.key, who: shot.story.who });
    }
  }
  return shots;
}
const lengths = (shots: { t: number }[]) => shots.slice(1).map((s, i) => s.t - shots[i].t);

test('a fight comes before quiet life, and stays until it is over', () => {
  const quiet = [story('wood'), story('gold', { x: 90 })];
  const shots = run(new Director(), 60, (t) =>
    t > 8 && t < 40 ? [...quiet, fight('battle', 80, { x: 120 })] : quiet,
  );
  const battle = shots.findIndex((s) => s.key === 'battle');
  expect(shots[battle].t).toBeLessThan(11);
  // it lingers on what is left
  expect(shots[battle + 1].t).toBeGreaterThan(42);
  expect(shots[battle + 1].t).toBeLessThan(46);
});

test('a good fight is left only for something clearly bigger', () => {
  const near = fight('first', 60);
  const go = (score: number) =>
    run(new Director(), 28, (t) =>
      t < 10 ? [near] : [near, fight('second', score, { x: 150, who: [3, 4] })],
    ).map((s) => s.key);
  expect(go(66)).toEqual(['first']);
  expect(go(90)).toEqual(['first', 'second']);
});

test('no flicking: scores that jump about do not make it jump', () => {
  const noise = (i: number, t: number) => 50 + 40 * Math.sin(t * (3 + i) + i * 2);
  const shots = run(new Director(), 300, (t) =>
    [0, 1, 2, 3, 4].map((i) =>
      fight(`f${i}`, noise(i, t), { x: 30 + i * 45, who: [i + 1, ((i + 1) % 5) + 1] }),
    ),
  );
  expect(Math.min(...lengths(shots))).toBeGreaterThanOrEqual(SHORTEST - DT);
  for (const { t } of shots) {
    const cuts = shots.filter((s) => s.t >= t && s.t < t + 60).length;
    expect(cuts).toBeLessThanOrEqual(CUTS + 1);
  }
});

test('two corners of one battle are one battle', () => {
  const shots = run(new Director(), 60, (t) => [
    fight('left', 85 + 10 * Math.sin(t)),
    fight('right', 85 - 10 * Math.sin(t), { x: 60 }),
  ]);
  expect(shots.length).toBeLessThan(6);
});

test('in quiet times everyone is seen in turn', () => {
  const quiet = [1, 2, 3, 4, 5, 6].flatMap((p) => [
    story(`${p}:wood`, { who: [p], x: p * 30, score: 14 + p }),
    story(`${p}:farm`, { who: [p], x: p * 30, z: 60, score: 14 + p }),
  ]);
  const shots = run(new Director(), 240, () => quiet);
  for (let p = 1; p <= 6; p++) {
    const n = shots.filter((s) => s.who[0] === p).length;
    expect(n).toBeGreaterThanOrEqual(shots.length / 6 - 2);
  }
  expect(Math.min(...lengths(shots))).toBeGreaterThan(5);
});

test('an army is followed into its fight without a change of picture', () => {
  const shots = run(new Director(), 30, (t) =>
    t < 9
      ? [story('march', { kind: 'march', heat: 1, score: 50, who: [1, 2], x: 40 + t })]
      : [fight('fight', 70, { x: 51 })],
  );
  expect(shots.map((s) => s.key)).toEqual(['march']);
});

test('it does not turn away from an army that is about to strike', () => {
  const army = (eta: number) => (t: number) => [
    story('march', { kind: 'march', heat: 1, score: 50, who: [1, 2], eta: eta - t }),
    story('wood', { who: [3], x: 120 }),
  ];
  expect(run(new Director(), 24, army(30)).map((s) => s.key)).toEqual(['march']);
  expect(run(new Director(), 24, army(200)).map((s) => s.key)).toContain('wood');
});

test('it can follow one player', () => {
  const d = new Director();
  d.only = 3;
  const shots = run(d, 60, () => [
    fight('big', 95),
    story('a', { who: [3] }),
    story('b', { who: [3], x: 80 }),
  ]);
  expect(shots.every((s) => s.who.includes(3))).toBe(true);
});

const FRAMES = {
  wide: { w: 1920, h: 1080 },
  tall: { w: 1080, h: 1920 },
  square: { w: 1080, h: 1080 },
  phone: { w: 390, h: 844 },
};
const aim = (o: Partial<Aim> = {}): Aim => ({ x: 60, z: 60, r: 6, kind: 'fight', n: 20, ...o });

test('the subject is in the middle part of every window', () => {
  for (const f of Object.values(FRAMES)) {
    for (const r of [2, 5, 8, 12]) {
      const zoom = zoomFor(aim({ r }), f);
      expect(LEVELS).toContain(zoom);
      // a very large crowd is shown from as far away as people can still be told apart
      if (zoom > 1) {
        expect(r * 56 * zoom).toBeLessThan(f.w * 0.5);
        expect(r * 28 * zoom).toBeLessThan(f.h * 0.4);
      }
    }
  }
});

test('it stays far enough away to see who is coming', () => {
  for (const f of Object.values(FRAMES)) {
    for (const close of [false, true]) {
      expect(zoomFor(aim({ r: 3, close }), f)).toBeLessThanOrEqual(1);
      expect(zoomFor(aim({ r: 3, n: 40, close }), f)).toBeLessThanOrEqual(close ? 1 : 0.75);
      expect(zoomFor(aim({ r: 3, kind: 'first', n: 1, close }), f)).toBeLessThanOrEqual(1.25);
    }
  }
});

test('the camera glides below its limits and arrives', () => {
  for (const f of Object.values(FRAMES)) {
    const c = new Crane(200);
    c.set(60, 60, 1);
    const to = aim({ x: 63, z: 58 });
    expect(c.go(to, f)).toBe(false);
    const side = Math.min(f.w, f.h);
    let was = 0;
    for (let t = 0; t < 8; t += DT) {
      c.move(to, f, DT);
      expect(c.speed).toBeLessThanOrEqual(side * FASTEST * 1.01);
      expect(Math.abs(c.speed - was) / DT).toBeLessThan(side * 1.2);
      was = c.speed;
    }
    const [a, b] = toPlane(c);
    const [p, q] = toPlane(to);
    expect(Math.hypot(a - p, b - q) * 56).toBeLessThan(side * 0.12);
    expect(c.speed).toBeLessThan(side * 0.02);
  }
});

test('far places are cut to behind a short blink', () => {
  const c = new Crane(200);
  c.set(40, 40, 1);
  const to = aim({ x: 150, z: 120 });
  expect(c.go(to, FRAMES.wide)).toBe(true);
  let dark = 0;
  for (let t = 0; t < 1; t += DT) {
    c.move(to, FRAMES.wide, DT);
    dark += c.veil > 0 ? DT : 0;
  }
  expect(Math.hypot(c.x - 150, c.z - 120)).toBeLessThan(2);
  expect(dark).toBeLessThan(0.6);
  expect(c.veil).toBe(0);
});

test('at the edge of the map it looks inward, and the subject stays in the picture', () => {
  const c = new Crane(200);
  const corner = aim({ x: 12, z: 100 });
  c.go(corner, FRAMES.wide);
  for (let t = 0; t < 2; t += DT) {
    c.move(corner, FRAMES.wide, DT);
  }
  expect(c.x).toBeGreaterThan(14);
  const [a, b] = toPlane(c);
  const [p, q] = toPlane(corner);
  expect(Math.abs(a - p) * 56 * c.zoom).toBeLessThan(1920 * 0.3);
  expect(Math.abs(b - q) * 56 * c.zoom).toBeLessThan(1080 * 0.3);
});

test('Auto hurries through quiet times, slows down for fights, and changes softly', () => {
  expect(paceFor(story('wood'), 3)).toBe(4);
  expect(paceFor(fight('small', 40), 3)).toBeGreaterThan(paceFor(fight('large', 80), 3));
  const march = (eta: number) => paceFor(story('army', { kind: 'march', heat: 1, eta }), 3);
  expect(march(90)).toBeGreaterThan(march(30));
  expect(march(30)).toBeGreaterThan(march(5));
  expect(paceFor(story('x', { kind: 'end', heat: 2 }), 3)).toBe(1);
  const p = new Pacer();
  let was = p.now;
  for (let t = 0; t < 20; t += DT) {
    const now = p.update(DT, t < 10 ? story('wood') : fight('large', 80), 1);
    expect(now / was).toBeGreaterThan(0.95);
    expect(now / was).toBeLessThan(1.05);
    was = now;
  }
  expect(was).toBeCloseTo(1.25);
  p.mode = 8;
  expect(p.update(DT, null, 0)).toBe(8);
});
