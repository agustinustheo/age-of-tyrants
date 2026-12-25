// What the caller reads when the allies answer.
import type { CallAnswer } from '@tyrants/sim';

const WHY: Record<NonNullable<CallAnswer['why']>, string> = {
  attacked: 'under attack',
  few: 'too few soldiers',
  way: 'no way to get there',
  away: 'busy with an attack',
};

const and = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Few lines, however many allies answer: one for those who come, and one for each reason not to. */
export function answerLines(
  answers: readonly CallAnswer[],
  people: readonly string[],
  nameOf: (player: number) => string,
): string[] {
  const lines: string[] = [];
  const names = (list: readonly CallAnswer[]) => and(list.map((a) => nameOf(a.p)));
  if (people.length) {
    lines.push(`${and(people)} ${people.length > 1 ? 'hear' : 'hears'} your call.`);
  }
  const [first, ...others] = answers.filter((a) => a.n);
  if (first) {
    const more = first.had && !others.length ? 'more ' : '';
    const parts = [
      `${nameOf(first.p)} sends ${first.n} ${more}soldiers`,
      ...others.map((a) => `${nameOf(a.p)} ${a.n}`),
    ];
    lines.push(`${and(parts)}.`);
  }
  const there = answers.filter((a) => !a.n && a.had);
  if (there.length) {
    const n = there.reduce((sum, a) => sum + (a.had ?? 0), 0);
    lines.push(
      `${n} ${n > 1 ? 'soldiers' : 'soldier'} of ${names(there)} ${n > 1 ? 'are' : 'is'} already helping you.`,
    );
  }
  const no = answers.filter((a) => !a.n && !a.had);
  for (const why of new Set(no.map((a) => a.why ?? 'few'))) {
    lines.push(`${names(no.filter((a) => (a.why ?? 'few') === why))} cannot come: ${WHY[why]}.`);
  }
  return lines;
}
