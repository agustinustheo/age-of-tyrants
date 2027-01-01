// The panels around the battlefield. This file decides what is drawn again and when. The panels are beside it.
import type { BUILD_MENU, Focus, Player, World } from '@tyrants/sim';
import { AGES, NEXT_AGE, TECHS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle, Game } from '../game/game.ts';
import { $, clock, esc, readable } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import { theme } from '../page/theme.ts';
import { watching } from '../online/words.ts';
import { does } from '../watch/names.ts';
import { Advice } from './advice.ts';
import { CallButton } from './call.ts';
import type { Slot, Slots } from './commands.ts';
import { commandsOf, KEYS } from './commands.ts';
import { listenToPanels } from './listen.ts';
import { addMessage } from './log.ts';
import { Minimap } from './minimap.ts';
import { Slate } from './parts.ts';
import type { Workers } from './resources.ts';
import { countWorkers, ORDER, symbol } from './resources.ts';
import { byScore, score } from './score.ts';
import { selectionPanel } from './selection.ts';
import type { Tip } from './tooltip.ts';
import { showTip } from './tooltip.ts';
import { WatchPanels } from './watch.ts';
import { WorkPanel } from './work.ts';

export type BuildPage = keyof typeof BUILD_MENU;

export class Hud {
  private readonly g: Battle;
  /** The page of buildings that is open in the command grid. */
  page: BuildPage | null = null;
  /** The buttons of the command grid as they are now. */
  items: Slots = [];
  workers: Workers = { f: 0, w: 0, g: 0, s: 0 };
  private readonly minimap: Minimap;
  private readonly advice: Advice;
  private readonly watch: WatchPanels;
  private readonly call: CallButton;
  readonly work: WorkPanel;
  private readonly res = new Slate($('#res'));
  private readonly age = new Slate($('#age'));
  private readonly info = new Slate($('#info'));
  private readonly hold = new Slate($('#hold'));
  private readonly scores = new Slate($('#scores'));
  /** What the command grid showed when it was last drawn. */
  private grid = '';

  /** Made once, when the first battle begins. */
  constructor(game: Game) {
    const g = game as Battle;
    this.g = g;
    listenToPanels(g, this);
    this.minimap = new Minimap(g);
    this.advice = new Advice(g);
    this.watch = new WatchPanels(g, this);
    this.call = new CallButton(g, this);
    this.work = new WorkPanel(g, this);
  }

  start(): void {
    const { g } = this;
    theme(g.show ? g.options.faction : g.w.players[g.me].faction);
    $('#hud').classList.toggle('show', !!g.show);
    this.grid = '';
    this.page = null;
    this.advice.reset();
    this.minimap.start();
    this.work.start();
    $('#log').innerHTML = '';
    $('#hud').hidden = false;
    this.refresh(true);
  }

  /** Presses a button of the grid. False when there is none. */
  use(i: number, shift: boolean): boolean {
    const c = this.items[i];
    if (!c) {
      return false;
    }
    if (c.why) {
      this.g.say(c.why, 'no');
      return true;
    }
    c.run(shift);
    if (!c.cost) {
      play('click');
    }
    this.refresh(true);
    return true;
  }

  /** What the right button does on a button of the grid. False when there is nothing. */
  more(i: number): boolean {
    const c = this.items[i];
    if (!c?.hold) {
      return false;
    }
    if (c.why) {
      this.g.say(c.why, 'no');
      return true;
    }
    c.hold();
    this.tip(null); // it told what this would do
    this.refresh(true);
    return true;
  }

  tip(t: Tip | null | undefined, e?: PointerEvent): void {
    showTip(this.g, t, e);
  }

  log(text: string, warn = false, who?: Player): void {
    addMessage(text, warn, who);
  }

  /** A spot on the minimap blinks. */
  ping(x: number, z: number): void {
    this.minimap.ping(x, z);
  }

  /** Brings the panels up to date. With `tidy` what is gone also leaves the selection. */
  refresh(tidy = false): void {
    const { g } = this;
    const { w, sel } = g;
    if (!g.battle) {
      return;
    }
    const p = w.players[g.me];
    if (tidy) {
      for (const i of [...sel]) {
        const e = w.get(i);
        if (!e || e.dead || (e.k === 'u' && e.inside)) {
          sel.delete(i);
        }
      }
    }
    this.call.refresh();
    if (g.show) {
      this.info.write(selectionPanel(g));
      this.hold.write(countdowns(w, true));
      this.watch.refresh(g.show);
      this.minimap.draw();
      return;
    }
    const { workers, idle } = countWorkers(g);
    this.workers = workers;
    this.work.refresh(idle);
    this.res.write(resourceBar(w, p, workers, this.work.first));
    this.age.write(ageBar(w, p));
    $('#tools time').textContent = clock(w.time);
    this.drawGrid(p);
    this.info.write(selectionPanel(g));
    this.hold.write(countdowns(w));
    this.scores.write(scoreList(w, g.me) + viewers(g));
    this.minimap.draw();
    this.advice.refresh(workers);
  }

  private drawGrid(p: Player): void {
    this.items = commandsOf(this.g);
    const poor = (c: Slot) => !!c.cost && !this.g.w.can(p, c.cost);
    const now = this.items
      .map((c) =>
        c ? [c.name, c.why ?? '', !!c.on, !!c.again, c.badge ?? '', poor(c)].join('~') : '-',
      )
      .join('|');
    if (now === this.grid) {
      return;
    }
    this.grid = now;
    $('#cmd').innerHTML = this.items.map((c, i) => gridButton(c, i, !!c && poor(c))).join('');
  }
}

function gridButton(c: Slot | null, i: number, poor: boolean): string {
  if (!c) {
    return '<div class="c nil"></div>';
  }
  const state =
    (c.on ? ' on' : '') + (c.again ? ' again' : '') + (c.why ? ' why' : poor ? ' poor' : '');
  const face = c.picture ? `<img src="${c.picture}" alt="">` : (c.icon ?? '');
  const badge = (c.badge ? `<em>${c.badge}</em>` : '') + (c.again ? `<s>${svg('again')}</s>` : '');
  return `<button type="button" class="c${state}" data-i="${i}" aria-label="${esc(c.name)}">${face}<kbd>${KEYS[i]}</kbd>${badge}</button>`;
}

function resourceBar(w: World, p: Player, workers: Workers, first: Focus | null): string {
  const full = p.pop >= p.cap && p.cap < (w.cfg.popCap || 200);
  return (
    ORDER.map(
      (k) =>
        `<div class="res${first ? ' may' : ''}${first === k ? ' first' : ''}" data-k="${k}">${symbol(k)}${Math.floor(p.res[k])}<i>${workers[k]}</i></div>`,
    ).join('') +
    `<div class="res${full ? ' bad' : ''}" data-k="pop">${svg('pop')}${p.pop}/${p.cap}</div>`
  );
}

/** How much of the price of the next age is there, for a player who saves for it. */
function saved(w: World, p: Player): number | null {
  const next = p.plan?.save ? NEXT_AGE[p.age] : null;
  if (!next) {
    return null;
  }
  const cost = w.tCost(p, next);
  const parts = ORDER.filter((k) => cost[k]).map((k) => p.res[k] / (cost[k] ?? 1));
  return Math.floor(Math.min(1, ...parts) * 100);
}

/** The age, and how far the next one is. */
function ageBar(w: World, p: Player): string {
  let part: number | null = null;
  for (const b of w.blds) {
    const q = b.owner === p.id ? b.q[0] : undefined;
    if (q?.k === 't' && TECHS[q.id].ageUp) {
      part = Math.round((q.t / TECHS[q.id].time) * 100);
    }
  }
  const kept = part === null ? saved(w, p) : null;
  const bar = part ?? kept;
  return `<b>${AGES[p.age]}</b>${bar === null ? '' : `<u class="${kept === null ? '' : 'saving'}"><i style="width:${bar}%"></i></u>`}`;
}

/** Who will win soon by a Wonder or the relics, and how long a battle still has when nobody can rebuild. */
const countdowns = (w: World, all = false): string =>
  Object.entries(w.hold)
    .map(([k, seconds]) => {
      const p = w.players[Number(k[0])];
      const relics = k.endsWith('relics');
      const text = relics ? 'holds every relic' : 'guards a Wonder';
      // in a watched battle the players are called by their factions, and one of those is plural
      const told = all
        ? does(p, text, relics ? 'hold every relic' : 'guard a Wonder')
        : `${p.name} ${text}`;
      return `<div>${esc(told)}: ${clock(seconds)}</div>`;
    })
    .concat(
      w.standoff ? `<div>Most units and finished buildings win: ${clock(w.standoff)}</div>` : [],
    )
    .join('');

/** Who watches, for the players. */
function viewers(g: Battle): string {
  const text = watching(g.net?.lob?.w ?? []);
  return text && `<p>${esc(text)}</p>`;
}

const scoreList = (w: World, me: number): string =>
  byScore(w)
    .map((q) => {
      const ally = q.id !== me && !w.foe(me, q.id) ? ' <small>ally</small>' : '';
      const t = `<span style="color:${readable(q.color)}">${esc(q.name)}${ally} ${score(q)}</span>`;
      return `<div>${q.dead ? `<s>${t}</s>` : t}</div>`;
    })
    .join('');
