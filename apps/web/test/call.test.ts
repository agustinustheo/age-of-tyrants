// What the caller reads: every ally answers, in few lines.
import { expect, test } from 'vitest';
import type { CallAnswer } from '@tyrants/sim';
import { answerLines } from '../src/game/answers.ts';

const NAMES = ['', 'You', 'Jarl Hroth', 'Sylwen', 'Lord Takeda', 'Lord Varric'];
const lines = (answers: CallAnswer[], people: string[] = []) =>
  answerLines(answers, people, (i) => NAMES[i]);

test('one ally answers in one line', () => {
  expect(lines([{ p: 2, n: 12 }])).toEqual(['Jarl Hroth sends 12 soldiers.']);
  expect(lines([{ p: 2, n: 5, had: 7 }])).toEqual(['Jarl Hroth sends 5 more soldiers.']);
  expect(lines([{ p: 2, n: 0, had: 7 }])).toEqual([
    '7 soldiers of Jarl Hroth are already helping you.',
  ]);
  expect(lines([{ p: 2, n: 0, had: 1 }])).toEqual([
    '1 soldier of Jarl Hroth is already helping you.',
  ]);
  expect(lines([{ p: 2, n: 0, why: 'attacked' }])).toEqual([
    'Jarl Hroth cannot come: under attack.',
  ]);
});

test('several allies share their lines', () => {
  expect(
    lines([
      { p: 2, n: 12 },
      { p: 3, n: 0, why: 'few' },
      { p: 4, n: 6, had: 2 },
      { p: 5, n: 0, why: 'few' },
    ]),
  ).toEqual([
    'Jarl Hroth sends 12 soldiers and Lord Takeda 6.',
    'Sylwen and Lord Varric cannot come: too few soldiers.',
  ]);
  expect(
    lines([
      { p: 2, n: 4 },
      { p: 3, n: 5 },
      { p: 4, n: 6 },
    ]),
  ).toEqual(['Jarl Hroth sends 4 soldiers, Sylwen 5 and Lord Takeda 6.']);
});

test('people hear it and decide themselves', () => {
  expect(lines([], ['Bo'])).toEqual(['Bo hears your call.']);
  expect(lines([{ p: 2, n: 0, why: 'way' }], ['Bo', 'Cy'])).toEqual([
    'Bo and Cy hear your call.',
    'Jarl Hroth cannot come: no way to get there.',
  ]);
});
