// Playing with friends: the way to other players, the room this player is in, and the match while it runs.
// The screens are finder.ts and room.ts, and words.ts has what they say when something goes wrong.
import type { Ad, Hub, MatchEvents, RoomConnection, RoomSettings } from '@tyrants/net';
import { findHub, fullToday, Match, readCode, SEATS, showCode } from '@tyrants/net';
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { $, find } from '../page/dom.ts';
import type { HeldSeat } from '../page/storage.ts';
import {
  readName,
  readSeat,
  readWatched,
  setSeatAside,
  writeSeat,
  writeWatched,
} from '../page/storage.ts';
import { joinFailed, reportDrift, watchRoom } from '../telemetry/online.ts';
import { telemetry } from '../telemetry/telemetry.ts';
import { guard } from '../telemetry/trouble.ts';
import { startBeat } from './beat.ts';
import { drawFinder } from './finder.ts';
import { drawRoom, PATIENCE } from './room.ts';
import { SERVER } from './server.ts';
import { ALL_LEFT, BAD_CODE, ENDED, NO_3D, NO_WORLD, UNREACHABLE, whyNot } from './words.ts';

/** Milliseconds between two notes of where this player is, for when the page is closed. */
const REMIND = 30_000;

interface Visit {
  /** The room, or null to open a new one. */
  code: string | null;
  /** What the player typed for it. */
  typed?: string;
  /** The seat this browser already has there. */
  held?: HeldSeat;
  /** They only want to watch. */
  watch?: boolean;
}

export class Friends {
  private readonly g: Game;
  /** The way to other players, once one is found. */
  hub: Hub | null = null;
  /** No way was found, and whether that is because the server has done all it may do today. */
  failed = false;
  full = false;
  link: RoomConnection | null = null;
  match: Match | null = null;
  code = '';
  /** Something to tell the player on the screen. */
  note = '';
  /** They want to go there, but still have a town in another battle. */
  asked: Visit | null = null;
  /** Milliseconds: when they came into this room. */
  since = 0;
  /** Proves who owns the seat. */
  private key = '';
  /** Counts rooms, to know when an answer comes too late. */
  private visits = 0;
  /** What the battle waits for. */
  private waits: string | null = null;
  /** What the server was last told about the room. */
  private ad = 'null';
  /** Did the battle go on at the last beat? The server closes rooms in which nothing happens for hours. */
  private runs = false;
  /** The seat as it was last written down, and when. */
  private kept = '';
  private keptAt = 0;
  private wasUp = true;
  /** When the battle last came whole from the host, for someone who watches. */
  private got = -1e9;
  private fade: ReturnType<typeof setTimeout> | undefined;
  /** A finger is down on the menu, and something has changed since. */
  private down = false;
  private due = false;

  constructor(g: Game) {
    this.g = g;
    startBeat(() => guard(g, 'the online beat', () => this.beat()));
  }

  private beat(): void {
    const now = performance.now();
    this.hub?.pump(now);
    const { match, link } = this;
    if (!match || !link) {
      return;
    }
    match.tick(now / 1000, document.hidden ? 40 : 10);
    if (this.g.net) {
      this.g.drain();
    }
    if (running(match) !== this.runs) {
      this.report(match);
    }
    if (now - this.keptAt > REMIND) {
      this.keep(match, true);
    }
    if (link.gone) {
      this.lose();
    } else if (link.up() !== this.wasUp) {
      this.wasUp = !this.wasUp;
      this.redraw();
    }
  }

  // ---- finding a way
  async reach(): Promise<Hub | null> {
    this.hub ??= await findHub(SERVER);
    if (this.hub) {
      this.hub.onGames = () => {
        if (this.g.place.at === 'friends') {
          this.redraw();
        }
      };
    }
    this.full = !this.hub && (await fullToday(SERVER ?? location.origin));
    return this.hub;
  }

  /** Opens the list of battles. */
  find(note = ''): void {
    this.note = note;
    this.failed = false;
    this.asked = null;
    this.g.go({ at: 'friends' });
  }

  /** Is the battle of that seat still going on? null when nobody can tell. */
  private async goesOn(s: HeldSeat): Promise<boolean | null> {
    const how = await (await this.reach())?.ask(s.code);
    return how ? !['missing', 'over', ...(s.waiting ? [] : ['away'])].includes(how) : null;
  }

  /** On the title screen: takes away the button to a battle that is over. */
  async checkSeat(): Promise<void> {
    const s = readSeat();
    const on = s && (await this.goesOn(s));
    if (this.g.place.at !== 'title') {
      return;
    }
    this.hub?.watch(false);
    if (on === false) {
      find('#menu [data-n=back]')?.remove();
    }
  }

  // ---- drawing
  /** Draws again what has changed, but never under a finger: that would swallow the click. */
  private redraw(): void {
    if (this.down) {
      this.due = true;
    } else if (this.g.place.at === 'room') {
      this.drawRoom();
    } else if (this.g.place.at === 'friends') {
      this.drawFinder();
    }
  }

  drawFinder(): void {
    if (this.hub) {
      this.hub.watch(true);
    } else if (!this.failed) {
      void this.reach().then((hub) => {
        this.failed = !hub;
        if (this.g.place.at === 'friends') {
          this.drawFinder();
        }
      });
    }
    drawFinder(this, this.g.options);
  }

  drawRoom(): void {
    if (!drawRoom(this, this.g.options, this.down)) {
      this.due = true;
    }
  }

  press(): void {
    this.down = true;
  }

  release(): void {
    this.down = false;
    if (this.due) {
      this.due = false;
      this.redraw();
    }
  }

  // ---- rooms
  /** Goes into the room with that code or link. */
  async enter(typed: string): Promise<void> {
    const code = readCode(typed);
    if (!code) {
      joinFailed('bad_code');
      this.find(BAD_CODE);
      return;
    }
    const held = readSeat();
    // a whole link says less than the code in it
    const said = typed.trim().length > 8 ? showCode(code) : typed.trim().toUpperCase();
    await this.visit(held?.code === code ? { code, held } : { code, typed: said });
  }

  /** Opens a new room. */
  async open(): Promise<void> {
    await this.visit({ code: null });
  }

  /** Back to the seat this browser has. */
  async back(): Promise<void> {
    const held = readSeat();
    if (held) {
      await this.visit({ code: held.code, held });
    }
  }

  /** Back to the battle this tab was watching before the page was loaded again. */
  async lookAgain(): Promise<void> {
    const code = readWatched();
    if (code) {
      await this.visit({ code, watch: true });
    }
  }

  /** Gets up from the seat, to watch the battle that is coming. Or the other way round. */
  async change(watch: boolean): Promise<void> {
    const { code, match } = this;
    if (match && !match.host && !match.playing) {
      this.forget();
      await this.visit({ code, watch });
    }
  }

  /** The player gives up the town they still have elsewhere. */
  async anyway(): Promise<void> {
    if (this.asked) {
      this.forget();
      await this.visit(this.asked);
    }
  }

  private async visit(to: Visit): Promise<void> {
    const { g } = this;
    this.drop();
    const visit = ++this.visits;
    const late = () => visit !== this.visits || g.place.at !== 'room';
    const { code, held } = to;
    this.asked = null;
    this.code = code ?? '';
    this.note = '';
    this.since = performance.now();
    g.go({ at: 'room' });

    const other = held || to.watch ? null : readSeat();
    if (other && !other.waiting && (await this.goesOn(other))) {
      // whoever can only watch there gives up nothing
      to.watch = code !== null && watchable(await this.hub?.ask(code));
      if (!to.watch) {
        if (!late()) {
          this.find();
          this.asked = to;
          this.drawFinder();
        }
        return;
      }
    }
    const hub = await this.reach();
    let entry = hub && (code === null ? await hub.open() : await hub.enter(code, wayIn(to)));
    if (hub && code !== null && entry && 'no' in entry && !held && watchable(entry.no)) {
      // no seat is left, but there is something to see
      to.watch = true;
      entry = await hub.enter(code, 'watch');
    }
    if (late()) {
      if (entry && 'link' in entry) {
        entry.link.close();
      }
      return;
    }
    if (!hub || !entry) {
      joinFailed('no_server');
      this.failed = true;
      g.go({ at: 'friends' });
      return;
    }
    hub.watch(false);
    if ('no' in entry) {
      joinFailed(entry.no);
      if (held && (entry.no === 'missing' || entry.no === 'over')) {
        this.forget();
      }
      if (to.watch) {
        writeWatched(null);
      }
      this.find(whyNot(entry.no, to.typed ?? showCode(code ?? '')));
      return;
    }
    const { link } = entry;
    if (to.watch) {
      this.sit(link, newKey(), null, ENDED, true);
      return;
    }
    // alone in a room that is not new: a host who has loaded the page again, or a battle everyone has left
    const alone = held && !(await meetOthers(link, held.waiting ? 1500 : 6000));
    if (late()) {
      link.close();
      return;
    }
    if (alone && !held.waiting) {
      joinFailed('over');
      link.close();
      this.forget();
      this.find(ENDED);
      return;
    }
    const rules = code === null || alone ? (held?.rules ?? {}) : null;
    this.sit(link, held?.key ?? newKey(), rules, held && !held.waiting ? ENDED : null);
  }

  /** In the room: `rules` are for its host, null for everyone else. */
  private sit(
    link: RoomConnection,
    key: string,
    rules: Partial<Record<keyof RoomSettings, unknown>> | null,
    /** What to say when everybody else turns out to be gone. */
    ended: string | null,
    watches = false,
  ): void {
    const { g } = this;
    this.key = key;
    this.link = link;
    this.code = link.code;
    this.ad = 'null';
    this.kept = '';
    this.wasUp = true;
    this.got = -1e9;
    this.since = performance.now();
    const { map, size, seed, start, speed, faction } = g.options;
    const m = new Match(
      link,
      { name: readName(), key, faction, watches },
      this.events(),
      rules && { map, size, seed, start, speed, ...rules },
    );
    this.match = m;
    writeWatched(watches ? link.code : null);
    if (watches) {
      setSeatAside(); // this tab comes back to here, and the seat stays theirs
    }
    this.changed(m);
    this.drawRoom();
    setTimeout(() => {
      if (this.match !== m || m.lob) {
        return;
      }
      if (link.up() && !others(link)) {
        joinFailed('away');
        this.leave();
        this.find(ended ?? whyNot('away', showCode(link.code)));
      } else {
        joinFailed('no_answer');
        this.drawRoom();
      }
    }, PATIENCE + 100);
  }

  /** Leaves the room or the battle. The place in a battle that goes on is kept: see readSeat. */
  leave(): void {
    if (this.match?.watches) {
      writeWatched(null);
    } else if (this.match?.playing) {
      setSeatAside();
    } else {
      this.forget();
    }
    this.drop();
    this.banner();
  }

  /** Gives up the place in the battle. Whoever watches has none, but maybe one in another battle. */
  forget(): void {
    if (this.match?.watches) {
      writeWatched(null);
    } else {
      writeSeat(null);
    }
  }

  /** Back to the room after a battle, with the same players. */
  again(): void {
    if (!this.match) {
      return;
    }
    this.match.again();
    this.g.net = null;
    this.g.go({ at: 'room' });
    this.banner();
  }

  private drop(): void {
    const { match, link } = this;
    this.match = this.link = null;
    this.g.net = null;
    if (match) {
      link?.report(null);
      match.leave();
    }
  }

  /** The room cannot be reached again. */
  private lose(): void {
    if (this.g.place.at === 'room') {
      const text = whyNot(this.link?.gone ?? 'lost', showCode(this.code));
      this.forget();
      this.drop();
      this.find(text);
      return;
    }
    const gone = this.link?.gone;
    const text =
      gone === 'today' || gone === 'idle'
        ? whyNot(gone, showCode(this.code))
        : gone === 'over'
          ? ALL_LEFT
          : UNREACHABLE;
    if (this.waits !== text) {
      this.waits = text;
      this.banner();
    }
  }

  // ---- what the match tells
  private events(): MatchEvents {
    const { g } = this;
    return {
      room: (m) => {
        if (m === this.match) {
          this.changed(m);
        }
      },
      begin: (cfg, slot, ready) => {
        this.waits = null;
        this.note = '';
        g.net = this.match;
        g.me = slot;
        const w = g.begin(cfg, ready);
        this.banner();
        return w;
      },
      failed: (why) => this.failedToBegin(why),
      note: (text, warn) => this.tell(text, warn),
      say: (player, text) => {
        if (g.battle) {
          g.battle.ui.log(text, false, g.battle.w.players[player]);
          play('click');
        }
      },
      wait: (text) => {
        if (!this.link?.gone) {
          this.waits = text;
          this.banner();
        }
      },
      state: (m) => {
        if (m.watches && m.w === g.w && m.lookout.got !== this.got) {
          if (this.got > 0) {
            g.freshShow(); // it was away for a while
          }
          this.got = m.lookout.got;
        }
        this.banner();
      },
      fault: (e, where) => telemetry.report(e, { where, level: 'warning' }),
      drift: reportDrift,
    };
  }

  /** The battle has begun, but not here. A host stays in the room, and a computer minds the town of anyone else. */
  private failedToBegin(why: unknown): void {
    const { g, match } = this;
    const text = g.v ? NO_WORLD : NO_3D;
    const where = g.v ? 'opening a battle' : '3D graphics';
    telemetry.report(why, { where });
    telemetry.track('error_shown', { where });
    g.net = null;
    clearTimeout(this.fade);
    if (match?.host) {
      this.note = text;
      g.go({ at: 'room' });
      return;
    }
    if (match?.watches) {
      this.leave();
      this.find(text);
      return;
    }
    this.keep(match, true);
    setSeatAside();
    this.drop();
    this.find(`${text} A computer minds your town until you come back.`);
  }

  private changed(m: Match): void {
    if (m.refused && !m.playing && !m.watches && !m.twin && !m.outdated && noSeat(m)) {
      // the last seat went, or the battle began, while they were on their way
      if (readSeat()?.code === this.code) {
        this.forget();
      }
      void this.visit({ code: this.code, watch: true });
      return;
    }
    watchRoom(m);
    if (m.refused && !m.playing) {
      const text = m.refused;
      // a seat that is taken by another tab stays theirs, and so does one for which this page is too old
      if (m.twin || (m.outdated && !m.watches)) {
        setSeatAside();
      } else {
        this.forget();
      }
      this.drop();
      this.find(text);
      return;
    }
    if (m.lob) {
      this.report(m);
      this.keep(m);
    }
    if (this.g.place.at === 'room') {
      this.redraw();
    }
  }

  /** The host tells the server how the room is, when that has changed. */
  private report(m: Match): void {
    this.runs = running(m);
    if (!m.lob) {
      return;
    }
    const { cfg, seats, map } = m.lob;
    const now: Ad['now'] = cfg ? 'begun' : seats.length >= SEATS ? 'full' : 'open';
    const ad: Ad | null = m.host
      ? { host: seats[0]?.n || '', map, n: seats.length, now, ...(this.runs && { run: true }) }
      : null;
    const s = JSON.stringify(ad);
    if (s !== this.ad) {
      this.ad = s;
      this.link?.report(ad);
    }
  }

  /** Writes down where this player sits, to come back to after a reload. */
  private keep(m: Match | null, again = false): void {
    if (m?.watches) {
      if (again) {
        this.keptAt = performance.now();
        writeWatched(this.code);
      }
      return;
    }
    if (!m?.lob?.seats.some((s) => s.g === m.tag) || (this.g.ended && m.playing)) {
      return;
    }
    const { map, size, start, speed, seed, cfg } = m.lob;
    const seat = {
      code: this.code,
      key: this.key,
      ...(!cfg && { waiting: true, ...(m.host && { rules: { map, size, start, speed, seed } }) }),
    };
    const s = JSON.stringify(seat);
    if (again || s !== this.kept) {
      this.kept = s;
      this.keptAt = performance.now();
      writeSeat({ ...seat, t: Date.now() });
    }
  }

  private tell(text: string, warn?: boolean): void {
    const { g } = this;
    if (g.battle) {
      g.battle.ui.log(text, warn);
      return;
    }
    const show = (note: string) => {
      this.note = note;
      if (g.place.at === 'room') {
        this.redraw();
      }
    };
    show(text);
    clearTimeout(this.fade);
    this.fade = setTimeout(show, 5000, '');
  }

  /** Says over the battlefield why nothing moves. */
  private banner(): void {
    const { g, match: m } = this;
    let text: string | null = null;
    if (g.w && m && g.net === m && !(m.watches && g.w.over)) {
      const who = m.paused === 'You' ? 'You have' : `${m.paused} has`;
      text = this.waits || (m.paused ? `${who} paused the battle` : null);
    }
    const b = $('#wait');
    b.hidden = !text;
    b.textContent = text || '';
    if (m && g.w) {
      g.showPause(!!m.paused);
    }
  }
}

/** Does its battle go on: begun, not paused, and not over? */
const running = (m: Match): boolean => !!m.w && !m.w.over && !m.paused;

/** Which way they go into the room. */
const wayIn = ({ held, watch }: Visit): 'back' | 'watch' | undefined =>
  held ? 'back' : watch ? 'watch' : undefined;

/** There is no seat, but a battle to watch. */
const watchable = (how: string | null | undefined): boolean => how === 'full' || how === 'begun';

/** The host has no seat for them, and it has nothing to do with who they are. */
const noSeat = ({ lob, tag }: Match): boolean =>
  !!lob && !lob.out.includes(tag) && (!!lob.cfg || lob.seats.length >= SEATS);

/** Is another player in the room? Those who watch are none. */
const others = (link: RoomConnection): boolean => link.players().some((id) => id !== link.id);

/** Waits up to `ms` milliseconds until someone else is in the room. */
async function meetOthers(link: RoomConnection, ms: number): Promise<boolean> {
  for (let i = 0; i < ms / 100 && !others(link); i++) {
    await new Promise((r) => setTimeout(r, 100));
  }
  return others(link);
}

const newKey = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
