// The panels of a battle that is watched: how everyone does, the speed, and what the camera shows.
import type { Player, World } from '@tyrants/sim';
import { AGES } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle } from '../game/game.ts';
import { $, clock, esc, readable, under } from '../page/dom.ts';
import type { Glyph } from '../page/glyphs.ts';
import { svg } from '../page/glyphs.ts';
import type { Count } from '../watch/history.ts';
import { countPeople } from '../watch/history.ts';
import type { Pace } from '../watch/pace.ts';
import { isPace, PACES } from '../watch/pace.ts';
import type { Show } from '../watch/show.ts';
import { strongest } from '../watch/show.ts';
import type { Hud } from './hud.ts';
import { Slate } from './parts.ts';
import { score } from './score.ts';
import type { Tip } from './tooltip.ts';

export const ROMAN = ['I', 'II', 'III', 'IV'];
const STEPS: readonly Pace[] = ['auto', ...PACES];

/** Hides everything but the picture, or brings it back. */
export function hidePanels(g: Battle, on: boolean): void {
  if (!g.show) {
    return;
  }
  g.show.clean = on;
  $('#hud').classList.toggle('clean', on);
  g.ui.tip(null);
  if (on) {
    g.select([]);
    g.pointer.at = 0; // the cursor goes at once, and comes back when it moves
  }
}

/** One step slower or faster, with Auto before the slowest. */
export function nextPace(show: Show, by: 1 | -1): void {
  const i = STEPS.indexOf(show.pacer.mode) + by;
  show.pacer.mode = STEPS[Math.max(0, Math.min(STEPS.length - 1, i))];
}

/** The heads of the columns. */
const COLUMNS: readonly { icon: Glyph; tip: Tip }[] = [
  { icon: 'up', tip: { name: 'Age', text: 'From I to IV.' } },
  { icon: 'pop', tip: { name: 'Population', text: 'Everyone this player has.' } },
  { icon: 'sword', tip: { name: 'Army', text: 'Soldiers, siege weapons and warships.' } },
  { icon: 'axe', tip: { name: 'Economy', text: 'Villagers, traders and fishing ships.' } },
  {
    icon: 'star',
    tip: { name: 'Score', text: 'What was gathered, trained, learned and destroyed.' },
  },
];
const TOOLS: readonly { id: Glyph; tip: Tip }[] = [
  { id: 'pause', tip: { name: 'Pause', key: 'P' } },
  {
    id: 'eye',
    tip: { name: 'Show only the battle', key: 'H', text: 'A click or Esc brings everything back.' },
  },
  { id: 'help', tip: { name: 'How to watch', key: 'F1' } },
  { id: 'menu', tip: { name: 'Game menu', key: 'Esc' } },
];

export class WatchPanels {
  private readonly g: Battle;
  private readonly ranks = new Slate($('#ranks'));
  private readonly shot = new Slate($('#shot'));
  private readonly deck = $('#deck');

  constructor(g: Battle, ui: Hud) {
    this.g = g;
    this.deck.innerHTML = `<time></time><div class="paces" role="group" aria-label="Speed">${STEPS.map(
      (s) =>
        `<button type="button" data-pace="${s}">${s === 'auto' ? 'Auto <i></i>' : `${s}×`}</button>`,
    ).join('')}</div>${TOOLS.map(
      ({ id, tip }) =>
        `<button class="tool" type="button" aria-label="${tip.name}" data-w="${id}">${svg(id)}</button>`,
    ).join('')}<p hidden></p>`;
    this.listen(ui);
  }

  private listen(ui: Hud): void {
    const { g, deck } = this;
    const [ranks, shot] = [$('#ranks'), $('#shot')];
    deck.addEventListener('click', (e) => {
      const pace = under(e, '[data-pace]')?.dataset.pace;
      const tool = under(e, '[data-w]')?.dataset.w;
      const mode = pace === 'auto' ? pace : Number(pace);
      if (g.show && isPace(mode)) {
        g.show.pacer.mode = mode;
        play('click');
      } else if (tool) {
        play('click');
        this.use(tool);
      }
      ui.refresh();
    });
    // these are drawn again while the pointer is on them, so they act on press, and on a key
    const press = (el: HTMLElement, f: (b: HTMLElement) => void) => {
      const on = (e: Event) => {
        const b = under(e, 'button');
        if (b) {
          play('click');
          f(b);
          ui.refresh();
        }
      };
      el.addEventListener('pointerdown', (e) => e.button || on(e));
      el.addEventListener('click', (e) => e.detail || on(e));
    };
    press(ranks, (b) => g.show?.follow(Number(b.dataset.p)));
    press(shot, (b) => (b.dataset.do === 'eyes' ? g.show?.look() : g.show?.direct()));
    for (const [el, tips] of [
      [ranks, COLUMNS],
      [deck, TOOLS],
    ] as const) {
      el.addEventListener('pointermove', (e) => {
        const i = under(e, '[data-tip]')?.dataset.tip ?? under(e, '[data-w]')?.dataset.w;
        const tip = tips.find((t, n) => ('id' in t ? t.id === i : String(n) === i));
        if (e.pointerType !== 'touch') {
          ui.tip(tip?.tip, e);
        }
      });
      el.addEventListener('pointerleave', () => ui.tip(null));
    }
  }

  private use(tool: string): void {
    const { g } = this;
    if (tool === 'pause') {
      g.pause();
    } else if (tool === 'eye') {
      hidePanels(g, true);
    } else {
      g.openDialog(tool === 'help' ? 'help' : 'menu');
    }
  }

  refresh(show: Show): void {
    const { g, deck } = this;
    const { w } = g;
    $('#hud').classList.toggle('clean', show.clean);
    if (show.clean) {
      return;
    }
    this.ranks.write(ranking(w, show));
    this.shot.write(this.caption(show));
    const { mode, now } = show.pacer;
    $('time', deck).innerHTML =
      clock(w.time + 0.01) + (show.limit ? ` <i>/ ${clock(show.limit)}</i>` : '');
    for (const b of deck.querySelectorAll<HTMLElement>('[data-pace]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pace === String(mode)));
    }
    $('[data-pace=auto] i', deck).textContent =
      mode === 'auto' ? `${Math.round(now * 2) / 2}×` : '';
    const slow = $('p', deck);
    slow.hidden = show.behind === null || g.held;
    slow.textContent = `This computer manages ${show.behind ?? 0}×.`;
    const pause = $('[data-w=pause]', deck);
    if (pause.classList.contains('on') !== g.paused) {
      pause.innerHTML = svg(g.paused ? 'play' : 'pause');
      pause.classList.toggle('on', g.paused);
    }
  }

  /** What the camera shows, and the way back to the director. */
  private caption(show: Show): string {
    const { players } = this.g.w;
    const { watching, caption, cast } = show;
    const flags = cast.map((p) => `<i style="background:${players[p].color}"></i>`).join('');
    const text = caption ? `<p>${flags}${esc(caption)}</p>` : '';
    if (watching.by === 'director') {
      return text;
    }
    const back =
      '<button type="button" data-do="back">Back to the director <kbd>Space</kbd></button>';
    if (watching.by === 'hand') {
      return `<div><span>You move the camera</span>${back}</div>`;
    }
    const eyes = `<button type="button" data-do="eyes" aria-pressed="${watching.eyes}">Only what they see <kbd>V</kbd></button>`;
    return `${text}<div><span>Following ${esc(players[watching.p].name)}</span>${eyes}${back}</div>`;
  }
}

/** Everyone in the order of their sides, so that nobody jumps around. */
function ranking(w: World, show: Show): string {
  const people = countPeople(w);
  const first = show.outcome?.team ?? strongest(w);
  const all = w.players.slice(1).sort((a, b) => a.team - b.team || a.id - b.id);
  const sides = new Set(all.map((p) => p.team)).size < all.length;
  const followed = show.watching.by === 'player' ? show.watching.p : 0;
  const heads = COLUMNS.map(({ icon }, i) => `<span data-tip="${i}">${svg(icon)}</span>`).join('');
  return `<div class="heads"><b></b>${heads}</div>${all
    .map((p, i) => {
      const gap = sides && i > 0 && all[i - 1].team !== p.team;
      return row(p, people[p.id], p.team === first, p.id === followed, gap);
    })
    .join('')}`;
}

function row(p: Player, n: Count, leads: boolean, followed: boolean, gap: boolean): string {
  const look = `${leads ? ' first' : ''}${p.dead ? ' dead' : ''}${gap ? ' gap' : ''}`;
  const cells = p.dead
    ? '<em>Defeated</em>'
    : `<span aria-label="${AGES[p.age]}">${ROMAN[p.age]}</span><span>${p.pop}</span><span>${n.army}</span><span>${n.workers}</span>`;
  return `<button type="button" class="who${look}" data-p="${p.id}" style="--c:${p.color};--t:${readable(p.color)}" aria-pressed="${followed}"${p.dead ? ' disabled' : ''}><kbd>${p.id}</kbd><b>${esc(p.name)}</b>${cells}<span>${score(p)}</span></button>`;
}
