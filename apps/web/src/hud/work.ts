// What villagers do when nobody has given them an order: the button at the map, its panel, and the resources in the top
// bar that show the choice.
import type { Focus, ResourceKey } from '@tyrants/sim';
import { FARM_LEAVES } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle } from '../game/game.ts';
import { selectIdle } from '../game/selecting.ts';
import { $, under } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import { readWork, writeWork } from '../page/storage.ts';
import type { Hud } from './hud.ts';
import { onHover, onPress } from './listen.ts';
import { Slate } from './parts.ts';
import { symbol } from './resources.ts';
import type { Tip } from './tooltip.ts';

/** The choices, in the order of their number keys. null for nobody. */
const CHOICES: readonly { focus: Focus | null; name: string; text: string; told: string }[] = [
  {
    focus: 'balanced',
    name: 'Balanced',
    text: `Villagers with nothing to do gather what you need most and help to build. When other food runs out they lay out farms, but always leave you ${FARM_LEAVES.balanced} wood.`,
    told: 'Free villagers gather what you need most.',
  },
  {
    focus: 'f',
    name: 'Food',
    text: 'Two of three gather food, and lay out farms when nothing else is left to eat. The others get what you need most.',
    told: 'Free villagers gather food first.',
  },
  {
    focus: 'w',
    name: 'Wood',
    text: 'Two of three cut wood. The others get what you need most. Nobody lays out farms.',
    told: 'Free villagers cut wood first.',
  },
  {
    focus: 'g',
    name: 'Gold',
    text: 'Two of three dig gold. The others get what you need most. Nobody lays out farms.',
    told: 'Free villagers dig gold first.',
  },
  {
    focus: 's',
    name: 'Stone',
    text: 'Two of three dig stone. The others get what you need most. Nobody lays out farms.',
    told: 'Free villagers dig stone first.',
  },
  {
    focus: null,
    name: 'Off',
    text: 'Every villager stops at once, even those you sent, and nobody takes work by themselves. Choose Off again to stop everyone.',
    told: 'All villagers have stopped and wait for your orders.',
  },
];

const TITLE = 'Villagers without orders';

const face = (f: Focus | null): string =>
  f === 'balanced' ? svg('scales') : f ? symbol(f) : svg('stop');

export class WorkPanel {
  private readonly g: Battle;
  private readonly ui: Hud;
  private readonly button = $('#idle');
  private readonly box = $('#work');
  private readonly slate = new Slate($('#work'));
  private readonly label = new Slate($('#idle'));
  /** This battle has been told what the player chose last time. */
  private asked = false;

  constructor(g: Battle, ui: Hud) {
    this.g = g;
    this.ui = ui;
    this.button.onclick = () => this.toggle();
    const tips = CHOICES.map((c): Tip => ({
      name: `${TITLE}: ${c.name}`,
      key: 'I',
      text: 'Choose what they do by themselves. The number counts those who stand about: . selects the next one.',
    }));
    onHover(ui, this.button, () => (this.open ? null : tips[this.chosen]));
    onPress(this.box, (e) => {
      const b = under(e, 'button');
      if (b?.dataset.n) {
        this.choose(Number(b.dataset.n));
      } else if (b) {
        this.toggle(false);
        selectIdle(g);
      }
    });
    // anywhere else closes it
    addEventListener(
      'pointerdown',
      (e) => {
        if (this.open && !under(e, '#work, #idle')) {
          this.toggle(false);
        }
      },
      true,
    );
    onPress($('#res'), (e) => {
      const k = under(e, '.res')?.dataset.k;
      const i = CHOICES.findIndex((c) => c.focus === k);
      if (this.focus && i >= 0) {
        this.choose(this.focus === k ? 0 : i);
      }
    });
  }

  private get focus(): Focus | null {
    return this.g.w.players[this.g.me].plan?.focus ?? null;
  }

  /** Its place in the list. */
  private get chosen(): number {
    return CHOICES.findIndex((c) => c.focus === this.focus);
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  start(): void {
    this.asked = false;
    this.box.hidden = true;
  }

  toggle(on = !this.open): void {
    this.box.hidden = !on;
    this.ui.tip(null);
    this.refresh();
  }

  /** Takes a choice by its place in the list. */
  choose(i: number): void {
    const c = CHOICES[i];
    if (!c) {
      return;
    }
    this.g.cmd(['steady', c.focus]);
    writeWork(c.focus);
    play('click');
    this.ui.log(c.told);
    this.toggle(false);
    this.ui.refresh();
  }

  /** What a resource in the top bar does when it is pressed. */
  tipFor(k: ResourceKey): string {
    const { focus } = this;
    return !focus
      ? ''
      : focus === k
        ? ' Free villagers gather this first. Click to go back to Balanced.'
        : ' Click to have free villagers gather this first.';
  }

  /** The resource they gather first, for the top bar. */
  get first(): Focus | null {
    return this.focus;
  }

  refresh(idle = Number(this.button.dataset.n) || 0): void {
    const { g } = this;
    const p = g.w.players[g.me];
    // a new battle begins with the choice of the last one. In a match the order needs a battle that runs
    if (!this.asked && (!g.net || g.w.tick > 0)) {
      this.asked = true;
      const last = readWork();
      // a battle begins with Off, and choosing that would stop everyone
      if (last && !p.plan && !p.dead && g.w.tick < 400) {
        g.cmd(['steady', last]);
      }
    }
    const { focus } = this;
    this.button.dataset.n = String(idle);
    this.button.classList.toggle('has', idle > 0);
    this.button.classList.toggle('open', this.open);
    this.button.setAttribute('aria-expanded', String(this.open));
    this.button.setAttribute('aria-label', `${TITLE}: ${CHOICES[this.chosen].name}`);
    this.label.write(`${focus ? face(focus) : svg('idle')}${idle ? `<em>${idle}</em>` : ''}`);
    if (this.open) {
      this.slate.write(this.panel(focus, idle));
    }
  }

  private panel(focus: Focus | null, idle: number): string {
    const buttons = CHOICES.map(
      (c, i) =>
        `<button type="button" data-n="${i}" class="${c.focus === focus ? 'on' : ''}" aria-pressed="${c.focus === focus}">${face(c.focus)}<b>${c.name}</b><kbd>${i + 1}</kbd></button>`,
    ).join('');
    const now = CHOICES.find((c) => c.focus === focus);
    const show = idle
      ? `<button type="button" class="idle">${svg('idle')}Show ${idle === 1 ? 'the one who stands' : `the ${idle} who stand`} about<kbd>.</kbd></button>`
      : '';
    return `<h4>${TITLE}</h4><div class="choices">${buttons}</div><p>${now?.text ?? ''}</p>${show}`;
  }
}
