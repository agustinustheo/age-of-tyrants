// The game as this page plays it: where the player is, the battle that runs, and what they have selected.
// It holds the state and what other parts call. The work is in the files beside it, as functions that take the Game.
import type { Match } from '@tyrants/net';
import type {
  Answer,
  BattleConfig,
  BuildingId,
  Command,
  Entity,
  Fighter,
  FormationId,
  Spot,
  Unit,
} from '@tyrants/sim';
import { FACTIONS, MAPS, World } from '@tyrants/sim';
import type { SoundName } from '../audio/effects.ts';
import { scene } from '../audio/music.ts';
import { play } from '../audio/play.ts';
import { wake } from '../audio/wake.ts';
import type { DialogName } from '../dialogs/dialogs.ts';
import { DIALOGS } from '../dialogs/dialogs.ts';
import { openChat } from '../hud/chat.ts';
import { Hud } from '../hud/hud.ts';
import { Pointer } from '../input/pointer.ts';
import type { Friends } from '../online/friends.ts';
import { $, find } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import type { Options, WatchOptions } from '../page/storage.ts';
import { leavingBattle, oldBattle, readOptions, readWatch } from '../page/storage.ts';
import { mapPicture } from '../saves/picture.ts';
import { newId } from '../saves/record.ts';
import { Saves } from '../saves/saves.ts';
import { drawSaves } from '../screens/saves.ts';
import { drawSetup } from '../screens/setup.ts';
import { drawTitle } from '../screens/title.ts';
import { battleBegan, battleEnded, battleLeft } from '../telemetry/battle.ts';
import { savesFailed } from '../telemetry/saves.ts';
import { telemetry } from '../telemetry/telemetry.ts';
import { allComputers } from '../watch/names.ts';
import { tellShow } from '../watch/play.ts';
import { Show } from '../watch/show.ts';
import type { Ghost, OrderMark } from '../view/marks.ts';
import { View } from '../view/view.ts';
import type { Alarm } from './news.ts';
import { tellNews } from './news.ts';
import { clearOverlay, sizeOverlay } from './overlay.ts';
import type { Place, Result } from './place.ts';
import { inBattle, isOver } from './place.ts';
import { select } from './selecting.ts';

/** What a click on the ground does next. */
export type Mode =
  | { t: 'build'; type: BuildingId; rot: 0 | 1; from: Spot | null }
  | { t: 'amove' | 'patrol' | 'garrison' };

/** The game while a battle is on. */
export type Battle = Game & { w: World; v: View; ui: Hud };

export class Game {
  place: Place = { at: 'title' };
  /** The box on top of everything else, if one is open. */
  dialog: DialogName | null = null;
  readonly options: Options = readOptions();
  readonly watchOptions: WatchOptions = readWatch();
  /** The setup screen makes a battle to watch, not one to play. */
  toWatch = false;
  /** Set right after this is made: they need each other. */
  friends!: Friends;
  readonly saves = new Saves({ old: oldBattle, leaving: leavingBattle }, mapPicture);

  // ---- the battle
  w: World | null = null;
  /** Made for the first battle, and kept. */
  v: View | null = null;
  ui: Hud | null = null;
  /** The match, when playing with other people. */
  net: Match | null = null;
  /** The director and all that goes with it, for a battle of computer players or of friends that is only watched. */
  show: Show | null = null;
  /** This player's number. 0 for someone who only watches. */
  me = 1;
  speed = 1.5;
  /** Seconds to play, and seconds since the last save. */
  acc = 0;
  saveT = 0;
  /** All saves of this battle carry it. */
  battleId = '';
  /** The battle whose player knows that it is not being saved. */
  warned = '';
  /** The last attack on this player, and when they were last told. */
  alarm: Alarm | null = null;
  alarmT = -99;
  /** An error has broken the battle: until it runs again, it is not saved over a good one. */
  broken = false;
  /** The goals for a first battle are hidden. */
  noAdvice = false;

  // ---- what the player is doing
  /** Ids of what is selected. */
  readonly sel = new Set<number>();
  mode: Mode | null = null;
  form: FormationId = 'line';
  /** Numbered groups of units. */
  groups: Record<string, number[]> = {};
  marks: OrderMark[] = [];
  ghosts: Ghost[] | null = null;
  /** What is under the pointer. */
  hover: Entity | null = null;
  /** A building waits for a second press before it is demolished. */
  sure: { id: number; t: number } | null = null;
  readonly pointer = new Pointer();
  /** Codes of the keys that are down. */
  readonly keys = new Set<string>();
  private said: { text: string; t: number } | null = null;

  /** This, when there is a battle. */
  get battle(): Battle | null {
    return this.w && this.v && this.ui ? (this as Battle) : null;
  }

  get paused(): boolean {
    return this.place.at === 'paused';
  }

  /** The battle is decided for this player. */
  get ended(): boolean {
    return isOver(this.place);
  }

  /** Time stands still in a battle against computers: it is paused, or a dialog is open. */
  get held(): boolean {
    return this.paused || !!this.dialog;
  }

  // ---- going from place to place
  /** Every change of place goes through here or through showPause, finish and watch below. */
  go(next: Place): void {
    if (inBattle(this.place) && !inBattle(next)) {
      this.closeBattle();
    }
    telemetry.step(next.at);
    this.place = next;
    $('#menu').hidden = inBattle(next);
    switch (next.at) {
      case 'title':
        drawTitle(this);
        break;
      case 'setup':
        drawSetup(this);
        break;
      case 'saves':
        drawSaves(this);
        break;
      case 'friends':
        this.friends.drawFinder();
        break;
      case 'room':
        this.friends.drawRoom();
        break;
    }
  }

  /**
   * `saved` is a battle that goes on from where it was, and `id` the one that its saves carry. A battle without a
   * person is watched: `film` is its time limit in seconds, or what a save has kept of the show.
   */
  begin(cfg: BattleConfig, saved: World | null = null, id = newId(), film: unknown = 0): World {
    const t0 = performance.now();
    this.go({ at: 'playing' });
    this.hideDialog();
    if (!this.v) {
      this.v = new View($<HTMLCanvasElement>('#gl'));
      if (innerWidth < 760) {
        this.v.zoom = 0.75;
      }
    }
    const { v } = this;
    const w = (this.w = saved ?? new World(cfg));
    this.battleId = id;
    this.show = (this.net ? this.net.watches : allComputers(cfg)) ? new Show(w, film) : null;
    this.me = this.show ? 0 : this.me || 1;
    this.sel.clear();
    this.groups = {};
    this.mode = null;
    this.marks = [];
    this.ghosts = null;
    this.hover = null;
    this.alarm = null;
    this.alarmT = -99;
    this.noAdvice = !!saved;
    this.broken = false;
    this.speed = cfg.speed || 1.5;
    w.ev.length = 0;
    v.reveal = v.everywhere = !!this.show;
    v.start(w, this.me);
    const home =
      w.blds.find((b) => b.owner === this.me && b.type === 'tc') ||
      w.units.find((u) => u.owner === this.me) ||
      w.blds.find((b) => b.owner === this.me);
    if (home) {
      v.center(home.x, home.z + 0.5);
    }
    this.ui ||= new Hud(this);
    this.ui.start();
    this.showPause(false);
    this.acc = 0;
    this.saveT = 0;
    scene('game');
    this.resize();
    $('#hud').classList.toggle('net', !!this.net);
    if (!saved && !this.show) {
      this.ui.log(
        `${FACTIONS[cfg.players[this.me - 1].faction].name} marches on ${MAPS[cfg.map].name}.`,
      );
    }
    battleBegan(this, cfg, saved, performance.now() - t0);
    return w;
  }

  /** The battle that is watched has moved on by a leap: what the director knew is out of date. */
  freshShow(): void {
    const { show, w } = this;
    if (show && w) {
      const { clean, watching } = show;
      this.show = new Show(w);
      this.show.clean = clean;
      if (watching.by === 'player') {
        this.show.follow(watching.p, watching.eyes);
      } else if (watching.by === 'hand') {
        this.show.takeOver();
      }
    }
  }

  private closeBattle(): void {
    if (!this.w) {
      return;
    }
    battleLeft();
    scene('title');
    this.w = null;
    this.show = null;
    $('#veil').style.opacity = '0';
    this.v?.stopWorld();
    $('#hud').hidden = true;
    $('#chat').hidden = true;
    this.hideDialog();
    clearOverlay();
  }

  /** Leaves the battle for the title screen. It does not save: see leaveBattle in saves/saving.ts. */
  quit(): void {
    if (this.net) {
      if (this.ended) {
        this.friends.forget();
      }
      this.friends.leave();
    }
    this.go({ at: 'title' });
  }

  pause(on = !this.paused): void {
    if (this.ended || this.net?.watches) {
      return;
    }
    if (this.net) {
      this.net.order([this.net.paused ? 'resume' : 'pause']);
      return;
    }
    this.showPause(on);
    if (on) {
      this.ui?.log(this.show ? 'Paused.' : 'Paused. You can still give orders.');
    }
  }

  showPause(on: boolean): void {
    if (this.place.at === 'playing' || this.place.at === 'paused') {
      this.place = { at: on ? 'paused' : 'playing' };
    }
    const b = $('[data-t=pause]');
    b.innerHTML = svg(on ? 'play' : 'pause');
    b.classList.toggle('on', on);
  }

  /** The battle is decided for this player, or, when they only watch, for everyone. */
  finish(result: Result): void {
    const was = this.place;
    this.place = { at: 'over', result };
    if (isOver(was)) {
      if (was.at === 'watching' || this.dialog === 'over') {
        this.hideDialog();
        this.openDialog('over');
      }
      return;
    }
    battleEnded(result);
    if (!this.net) {
      this.saves.finish(this.battleId).catch(savesFailed);
    }
    play(result.won ? 'win' : 'lose');
    setTimeout(() => {
      if (this.w && this.ended) {
        this.hideDialog();
        this.openDialog('over');
      }
    }, 1600);
  }

  /** Stays to see the rest of a battle that is over for this player. */
  watch(): void {
    if (!isOver(this.place) || !this.v) {
      return;
    }
    scene('game');
    this.place = { at: 'watching', result: this.place.result };
    this.v.reveal = true;
    this.shut();
  }

  // ---- dialogs
  /** Opens a dialog, or closes the one that is open. */
  openDialog(name: DialogName): void {
    if (this.dialog) {
      this.shut();
      return;
    }
    wake();
    this.dialog = name;
    const m = $('#modal');
    m.hidden = false;
    this.shield(true);
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true">${DIALOGS[name](this)}</div>`;
    (find('[data-end] .go', m) ?? find('button', m))?.focus({ preventScroll: true });
  }

  /** Closes the dialog. The one at the end of a battle stays until the player chooses. */
  shut(): void {
    if (this.dialog === 'over' && this.place.at === 'over') {
      return;
    }
    const back = this.dialog === 'saves' && this.place.at === 'over';
    this.hideDialog();
    this.ui?.tip(null);
    if (back) {
      this.openDialog('over');
    }
  }

  /** Opens a dialog in place of the one that is open. */
  swapDialog(name: DialogName): void {
    this.hideDialog();
    this.openDialog(name);
  }

  private hideDialog(): void {
    this.dialog = null;
    $('#modal').hidden = true;
    this.shield(false);
  }

  /** Behind a dialog nothing can be reached, by Tab either. */
  private shield(on: boolean): void {
    for (const behind of ['#hud', '#menu']) {
      $(behind).inert = on;
    }
  }

  // ---- talking to the player
  /** A warning. The same one is not repeated at once. */
  say(text: string, sound?: SoundName): void {
    const now = performance.now();
    if (text !== this.said?.text || now - this.said.t > 1500) {
      this.ui?.log(text, true);
    }
    this.said = { text, t: now };
    if (sound) {
      play(sound);
    }
  }

  /** Opens the line to talk to the other players. */
  talk(): void {
    if (this.net && !this.show) {
      openChat();
      this.keys.clear();
    }
  }

  /** Shows and plays what has happened in the simulation since the last time. */
  drain(): void {
    const { battle, show } = this;
    if (battle && show) {
      tellShow(battle, show);
    } else if (battle) {
      tellNews(battle);
    }
  }

  resize(): void {
    sizeOverlay();
    this.v?.resize();
  }

  // ---- giving orders
  /**
   * Every order goes out as plain data: straight into the simulation when playing alone, by way of the other
   * players in a match. The answer is a reason when it cannot be done.
   */
  cmd(c: Command): Answer {
    if (!this.w || this.show) {
      return null; // who watches gives no orders
    }
    if (!this.net) {
      return this.w.exec(this.me, c);
    }
    const r = this.w.exec(this.me, c, true);
    if (typeof r !== 'string' || c[0] === 'smart') {
      this.net.order(c);
    }
    return r;
  }

  setMode(m: Mode | null): void {
    this.mode = m;
    this.ghosts = null;
    this.ui?.refresh();
  }

  mark(x: number, z: number, c: string): void {
    this.marks.push({ x, z, c, t: 0 });
  }

  /** What is selected and belongs to this player. */
  mineSel(): Fighter[] {
    if (this.show) {
      return [];
    }
    return [...this.sel].flatMap((i) => {
      const e = this.w?.get(i);
      return e && e.k !== 'r' && e.owner === this.me ? [e] : [];
    });
  }

  /** The units among them. */
  mineUnits(): Unit[] {
    return this.mineSel().filter((e) => e.k === 'u');
  }

  select(es: readonly Entity[], add = false): void {
    if (this.battle) {
      select(this.battle, es, add);
    }
  }
}
