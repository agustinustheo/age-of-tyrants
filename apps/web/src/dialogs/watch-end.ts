// The end of a battle that was watched: who won and how, and how everyone did over time.
import type { Player, World } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { byScore, score } from '../hud/score.ts';
import { ROMAN } from '../hud/watch.ts';
import { $, clock, esc, find, readable } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import { btn } from '../screens/parts.ts';
import type { Line, Mark } from '../watch/history.ts';
import { LINES } from '../watch/history.ts';
import { does, listOf } from '../watch/names.ts';
import type { Outcome, Show } from '../watch/show.ts';

const LINE_NAME: Record<Line, string> = { score: 'Score', army: 'Army', workers: 'Villagers' };
/** What the chart shows. It stays for the next battle. */
let shown: Line = 'score';

export function watchEnd(g: Game, show: Show, w: World): string {
  const { outcome } = show;
  if (!outcome) {
    return '';
  }
  const winners = w.players.filter((p) => p.id && p.team === outcome.team);
  const title =
    winners.length > 1
      ? `${listOf(winners.map((p) => p.name))} win`
      : does(winners[0], 'wins', 'win');
  const saves = g.saves.list.length ? btn('saves', 'Saved battles') : '';
  const next = !g.net
    ? btn('watchAgain', 'Watch again', 'go') + btn('watchSetup', 'Change the setup') + saves
    : g.friends.link?.gone
      ? ''
      : btn('room', 'Watch the next one', 'go');
  return `<div class="watch-end" data-end="1"><h2>${esc(title)}</h2><p>${reason(outcome, show, winners.length > 1)}${outcome.why === 'time' ? '' : ` The battle took ${clock(w.time)}.`}</p>
  <div class="lines"><div class="paces" role="group" aria-label="What the chart shows">${LINES.map(
    (l) =>
      `<button type="button" data-line="${l}" aria-pressed="${l === shown}">${LINE_NAME[l]}</button>`,
  ).join(
    '',
  )}</div><small><span><svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.500" fill="currentColor"/></svg>New age</span><span>${svg('attack')}Big battle</span><span>${svg('close')}Defeated</span></small></div>
  <div id="chart">${chart(show, w)}</div>
  <table><tr><th>Player</th><th>Trained</th><th>Kills</th><th>Lost</th><th>Razed</th><th>Gathered</th><th>Score</th></tr>${byScore(
    w,
  )
    .map(row)
    .join('')}</table><div class="row">${next}${btn('quit', 'Main menu')}</div></div>`;
}

function reason({ why }: Outcome, show: Show, many: boolean): string {
  switch (why) {
    case 'time':
      return `The ${Math.round(show.limit / 60)} minutes were up, and ${many ? 'their side' : 'they'} had the highest score.`;
    case 'wonder':
      return 'Their Wonder stood for 200 seconds.';
    case 'relics':
      return 'They held every relic for 200 seconds.';
    case 'town':
      return 'The last enemy Town Center fell before the Fang Age and could not be rebuilt.';
    case 'standoff':
      return 'No side could rebuild, and they stood strongest when the 5 minutes ended.';
    default:
      return 'No enemy is left on the field.';
  }
}

const dot = (p: Player): string => `<i class="dot" style="background:${p.color}"></i>`;
const row = (p: Player): string =>
  `<tr><td>${dot(p)}${esc(p.name)}</td><td>${p.stat.trained}</td><td>${p.stat.kills}</td><td>${p.stat.lost}</td><td>${p.stat.razed || 0}</td><td>${Math.round(p.stat.gathered)}</td><td>${score(p)}</td></tr>`;

// ---- the chart
interface Scale {
  W: number;
  H: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  from: number;
  to: number;
  most: number;
}
const px = (s: Scale, t: number): number =>
  s.left + ((t - s.from) / (s.to - s.from)) * (s.W - s.left - s.right);
const py = (s: Scale, v: number): number =>
  s.H - s.bottom - (v / s.most) * (s.H - s.top - s.bottom);

/** Round steps for an axis, at most n of them. */
function stepFor(range: number, n: number, steps: readonly number[]): number {
  return steps.find((q) => range / q <= n) ?? steps[steps.length - 1];
}
const HUNDREDS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
const MINUTES = [1, 2, 5, 10, 20, 30, 60, 120].map((m) => m * 60);

function scaleOf(show: Show, w: World): Scale {
  const { rows, from, step } = show.history;
  const W = Math.round(Math.max(280, Math.min(860, innerWidth - 86)));
  const k = LINES.indexOf(shown);
  const peak = Math.max(4, ...rows.map((r) => Math.max(...r.filter((_, i) => i % 3 === k))));
  const tick = stepFor(peak, 4, HUNDREDS);
  return {
    W,
    H: Math.round(Math.max(150, Math.min(250, innerHeight * 0.33))),
    left: 46,
    right: W > 560 ? 158 : 10,
    top: 26,
    bottom: 24,
    from,
    to: Math.max(from + step, w.time),
    most: Math.ceil(peak / tick) * tick,
  };
}

/** When a player was defeated, or the end. */
const lastOf = (marks: readonly Mark[], p: number, to: number): number =>
  marks.find((m) => m.k === 'defeat' && m.p === p)?.t ?? to;

function chart(show: Show, w: World): string {
  const s = scaleOf(show, w);
  const { marks } = show.history;
  const every = stepFor(s.most, 4, HUNDREDS);
  const minutes = stepFor(s.to - s.from, s.W > 560 ? 9 : 5, MINUTES);
  let grid = '';
  for (let v = 0; v <= s.most; v += every) {
    const y = Math.round(py(s, v)) + 0.5;
    grid += `<path class="grid" d="M${s.left} ${y}H${s.W - s.right}"/><text x="${s.left - 7}" y="${y + 4}" text-anchor="end">${v}</text>`;
  }
  for (let t = Math.ceil(s.from / minutes) * minutes; t <= s.to; t += minutes) {
    grid += `<text x="${px(s, t)}" y="${s.H - 6}" text-anchor="middle">${t / 60}${t ? '' : ' min'}</text>`;
  }
  const players = w.players.slice(1);
  const ends: { p: Player; y: number }[] = [];
  let lines = '';
  let dots = '';
  for (const p of players) {
    const stop = lastOf(marks, p.id, s.to);
    const pts = show.history.line(p.id, shown).filter(([t]) => t <= stop);
    const at = (t: number): number => valueAt(pts, t);
    const color = readable(p.color);
    lines += `<path class="line" stroke="${color}" d="${pts
      .map(([t, v], i) => `${i ? 'L' : 'M'}${px(s, t).toFixed(1)} ${py(s, v).toFixed(1)}`)
      .join('')}"/>`;
    for (const m of marks) {
      if (m.k === 'fight' || m.p !== p.id) {
        continue;
      }
      const [a, b] = [px(s, m.t), py(s, at(m.t))];
      dots +=
        m.k === 'age'
          ? `<circle cx="${a}" cy="${b}" r="4.500" fill="${color}" stroke="#2a2724" stroke-width="2"/>`
          : `<path d="M${a - 5} ${b - 5}l10 10m0-10l-10 10" stroke="${color}" stroke-width="2.500"/>`;
    }
    ends.push({ p, y: py(s, at(stop)) });
  }
  return `<svg class="chart" viewBox="0 0 ${s.W} ${s.H}" role="img" aria-label="${LINE_NAME[shown]} of every player over time. The table below has the final numbers.">${grid}${lines}${dots}${battles(s, marks)}${s.right > 100 ? names(s, ends) : ''}<path class="cross" d=""/></svg>`;
}

const valueAt = (pts: readonly (readonly [number, number])[], t: number): number =>
  pts.findLast(([q]) => q <= t + 1e-6)?.[1] ?? pts[0]?.[1] ?? 0;

/** The big battles, on a line of their own over the chart. The biggest come first, and none covers another. */
function battles(s: Scale, marks: readonly Mark[]): string {
  const taken: number[] = [];
  return marks
    .flatMap((m) => (m.k === 'fight' ? [m] : []))
    .sort((a, b) => b.lost - a.lost)
    .flatMap((m) => {
      const a = px(s, m.t);
      if (taken.some((q) => Math.abs(q - a) < 19)) {
        return [];
      }
      taken.push(a);
      return [
        `<g transform="translate(${a - 7} 5) scale(.6)" color="#efeae0">${svg('attack').replace(/<\/?svg[^>]*>/g, '')}</g>`,
      ];
    })
    .join('');
}

/** The names at the ends of the lines, moved apart where they would touch. */
function names(s: Scale, ends: { p: Player; y: number }[]): string {
  const gap = 16;
  const rows = ends.sort((a, b) => a.y - b.y);
  rows.forEach((e, i) => {
    e.y = Math.max(e.y, i ? rows[i - 1].y + gap : s.top);
  });
  for (let i = rows.length - 1, low = s.H - s.bottom; i >= 0; i--, low -= gap) {
    rows[i].y = Math.min(rows[i].y, low);
  }
  const x = s.W - s.right + 9;
  return rows
    .map(
      ({ p, y }) =>
        `<rect x="${x}" y="${y - 5}" width="9" height="9" fill="${p.color}"/><text class="name" x="${x + 15}" y="${y + 4}">${esc(p.name)}</text>`,
    )
    .join('');
}

export function chooseLine(g: Game, line: string | undefined): void {
  const next = LINES.find((l) => l === line);
  if (!next || !g.show || !g.w) {
    return;
  }
  shown = next;
  $('#chart').innerHTML = chart(g.show, g.w);
  for (const b of $('#modal').querySelectorAll<HTMLElement>('[data-line]')) {
    b.setAttribute('aria-pressed', String(b.dataset.line === line));
  }
}

/** The numbers at the time under the pointer. */
export function pointAtChart(g: Game, e: PointerEvent): void {
  const { show, w } = g;
  const box = find('#chart');
  if (!show || !w || !box) {
    return;
  }
  const s = scaleOf(show, w);
  const r = box.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * s.W;
  const over =
    e.clientY >= r.top && e.clientY <= r.bottom && x >= s.left && x <= s.W - s.right && !!r.width;
  const old = find('div', box);
  if (!over) {
    old?.remove();
    $('.cross', box).setAttribute('d', '');
    return;
  }
  const { history } = show;
  const t = s.from + ((x - s.left) / (s.W - s.left - s.right)) * (s.to - s.from);
  const near = ((s.to - s.from) / (s.W - s.left - s.right)) * 8;
  const values = w.players
    .slice(1)
    .filter((p) => lastOf(history.marks, p.id, s.to) >= t)
    .map((p) => ({ p, v: valueAt(history.line(p.id, shown), t) }))
    .sort((a, b) => b.v - a.v)
    .map(({ p, v }) => `<p>${dot(p)}${esc(p.name)}<b>${v}</b></p>`);
  const news = history.marks.filter((m) => Math.abs(m.t - t) < near).map((m) => tell(m, w));
  const tip = old ?? box.appendChild(document.createElement('div'));
  tip.innerHTML = `<b>${clock(t)}</b>${values.join('')}${[...new Set(news)].join('')}`;
  const left = x > s.W / 2;
  if (s.W < 560) {
    // no room beside the line, so it goes into the other half
    tip.style.left = left ? `${s.left + 4}px` : 'auto';
    tip.style.right = left ? 'auto' : '4px';
    $('.cross', box).setAttribute('d', `M${x} ${s.top - 4}V${s.H - s.bottom}`);
    return;
  }
  tip.style.left = left ? 'auto' : `${(x / s.W) * 100 + 1.5}%`;
  tip.style.right = left ? `${100 - (x / s.W) * 100 + 1.5}%` : 'auto';
  $('.cross', box).setAttribute('d', `M${x} ${s.top - 4}V${s.H - s.bottom}`);
}

function tell(m: Mark, w: World): string {
  if (m.k === 'fight') {
    return `<p>${esc(listOf(m.who.map((p) => w.players[p].name)))} fight. ${m.lost} lost.</p>`;
  }
  const p = w.players[m.p];
  return m.k === 'age'
    ? `<p>${esc(does(p, 'reaches', 'reach'))} age ${ROMAN[m.age]}.</p>`
    : `<p>${esc(does(p, 'is', 'are'))} defeated.</p>`;
}
