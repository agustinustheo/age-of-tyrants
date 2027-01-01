// The end of a battle: who won, why, and how everyone did.
import type { Player, World } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import type { Result } from '../game/place.ts';
import { isOver } from '../game/place.ts';
import { byScore, score } from '../hud/score.ts';
import { clock, esc, readable } from '../page/dom.ts';
import { btn } from '../screens/parts.ts';
import { watchEnd } from './watch-end.ts';

const WON: Partial<Record<NonNullable<Result['why']>, string>> = {
  wonder: 'Your Wonder still stands.',
  relics: 'The relics are yours.',
  town: "The enemy's last Town Center fell before the Fang Age, so they could not rebuild.",
  standoff: 'No side could rebuild, and your side stood strongest when the 5 minutes ended.',
};
const LOST: Partial<Record<NonNullable<Result['why']>, string>> = {
  wonder: 'An enemy Wonder outlasted you.',
  relics: 'The enemy kept every relic.',
  town: 'Your last Town Center fell before the Fang Age, so you could not rebuild.',
  standoff: 'No side could rebuild, and the enemy stood strongest when the 5 minutes ended.',
};

export function endDialog(g: Game): string {
  const { w, place } = g;
  if (!w || !isOver(place)) {
    return '';
  }
  if (g.show) {
    return watchEnd(g, g.show, w);
  }
  const { won, why } = place.result;
  const reason = won
    ? ((why && WON[why]) ?? 'No enemy banner is left on the field.')
    : ((why && LOST[why]) ?? 'Your town has fallen.');
  return `<div data-end="1"><h2>${won ? 'Victory' : 'Defeat'}</h2><p style="margin-bottom:10px">${reason} ${clock(w.time)} played.</p><table><tr><th>Player</th><th>Trained</th><th>Kills</th><th>Lost</th><th>Razed</th><th>Gathered</th><th>Score</th></tr>${byScore(w).map(line).join('')}</table><div class="row" style="margin-top:18px">${next(g, w)}${btn('quit', 'Main menu')}</div></div>`;
}

const line = (p: Player): string =>
  `<tr><td style="color:${readable(p.color)}">${esc(p.name)}</td><td>${p.stat.trained}</td><td>${p.stat.kills}</td><td>${p.stat.lost}</td><td>${p.stat.razed || 0}</td><td>${Math.round(p.stat.gathered)}</td><td>${score(p)}</td></tr>`;

function next(g: Game, w: World): string {
  const watch = w.over ? '' : btn('watch', 'Watch the rest', g.net ? 'go' : '');
  if (g.net) {
    return (w.over ? btn('room', 'Back to the room', 'go') : '') + watch;
  }
  const saves = g.saves.list.length ? btn('saves', 'Saved battles') : '';
  return btn('again', 'New battle', 'go') + saves + watch;
}
