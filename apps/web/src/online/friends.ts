// Playing with friends: the way to other players, the room this player is in, and the match while it runs.
// The screens are finder.ts and room.ts. Known weakness, for whoever works on playing online: a battle that fails to
// begin leaves a black screen, because the match calls Game.begin and nothing catches what it throws.
import type { Hub, MatchEvents, RoomConnection, Speed } from '@tyrants/net';
import { findHub, isCode, Match, SEATS } from '@tyrants/net';
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { readName, writeSeat } from '../page/storage.ts';
import { joinFailed, reportDrift, watchRoom } from '../telemetry/online.ts';
import { telemetry } from '../telemetry/telemetry.ts';
import { guard } from '../telemetry/trouble.ts';
import { startBeat } from './beat.ts';
import { drawFinder } from './finder.ts';
import { drawRoom } from './room.ts';

export class Friends {
  private readonly g: Game;
  /** The way to other players, once one is found. */
  hub: Hub | null = null;
  /** No way was found. */
  failed = false;
  link: RoomConnection | null = null;
  match: Match | null = null;
  code = '';
  /** Something to tell the player on the screen. */
  note = '';
  /** Milliseconds: when they came into this room. */
  since = 0;
  /** Proves who owns the seat. */
  private key = '';
  /** What the battle waits for. */
  private waits: string | null = null;
  /** The listing as it was last sent. */
  private ad = '';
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
    if (this.match) {
      this.match.tick(now / 1000, document.hidden ? 40 : 10);
      if (this.g.net) {
        this.g.drain();
      }
    }
  }

  // ---- finding a way
  async reach(): Promise<Hub | null> {
    this.hub ??= await findHub();
    if (this.hub) {
      this.hub.onGames = () => {
        if (this.g.place.at === 'friends') {
          this.redraw();
        }
      };
    }
    return this.hub;
  }

  /** Opens the list of battles. */
  find(note = ''): void {
    this.note = note;
    this.failed = false;
    this.g.go({ at: 'friends' });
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
    if (!this.hub && !this.failed) {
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
  /** Goes into a room. `host` opens it. `key` is for a seat this browser already has. */
  async enter(typed: string, { host = false, key = '' } = {}): Promise<void> {
    const { g } = this;
    const code = typed.trim().toLowerCase();
    if (!isCode(code)) {
      joinFailed('bad_code');
      this.note = 'A code is five letters and numbers, like k7mpq.';
      g.go({ at: 'friends' });
      return;
    }
    this.drop();
    this.code = code;
    this.note = '';
    this.ad = '';
    this.since = performance.now();
    g.go({ at: 'room' });
    const hub = await this.reach();
    const link = hub && (await hub.enter(code));
    if (g.place.at !== 'room' || this.code !== code) {
      link?.close();
      return;
    }
    if (!link) {
      joinFailed(hub ? 'not_opened' : 'no_connection');
      this.note = hub ? 'That room could not be opened. It may be full.' : '';
      g.go({ at: 'friends' });
      return;
    }
    this.key = key || newKey();
    this.link = link;
    const { map, seed, start, speed, faction } = g.options;
    const m = new Match(
      link,
      { name: readName() || 'Player', key: this.key, faction },
      this.events(),
      host ? { map, seed, start, speed: speed as Speed } : null,
    );
    this.match = m;
    this.changed(m);
    this.drawRoom();
    setTimeout(() => {
      if (g.place.at === 'room') {
        this.drawRoom();
      }
      if (m === this.match && !m.lob) {
        joinFailed('nobody_there');
      }
    }, 7000);
  }

  /** Leaves the room or the battle. The place in a battle is kept: see readSeat. */
  leave(): void {
    this.drop();
    this.banner();
  }

  /** Gives up the place in the battle. */
  forget(): void {
    writeSeat(null);
  }

  /** Back to the room after a battle, with the same players. */
  again(): void {
    if (!this.match) {
      return;
    }
    this.forget();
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
      link?.advertise(null);
      match.leave();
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
      begin: (cfg, slot) => {
        this.waits = null;
        g.net = this.match;
        g.me = slot;
        writeSeat({ code: this.code, key: this.key, t: Date.now() });
        const w = g.begin(cfg);
        this.banner();
        return w;
      },
      note: (text, warn) => this.tell(text, warn),
      say: (player, text) => {
        if (g.battle) {
          g.battle.ui.log(text, false, g.battle.w.players[player]);
          play('click');
        }
      },
      wait: (text) => {
        this.waits = text;
        this.banner();
      },
      state: () => this.banner(),
      fault: (e, where) => telemetry.report(e, { where, level: 'warning' }),
      drift: reportDrift,
    };
  }

  private changed(m: Match): void {
    watchRoom(m);
    if (m.host && m.lob) {
      const { cfg, seats, map } = m.lob;
      const ad =
        cfg || seats.length >= SEATS ? null : { host: seats[0]?.n || '', map, n: seats.length };
      const s = JSON.stringify(ad);
      if (s !== this.ad) {
        this.ad = s;
        this.link?.advertise(ad);
      }
    }
    if (this.g.place.at === 'room') {
      this.drawRoom();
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
        this.drawRoom();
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
    if (g.w && m && g.net === m) {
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

const newKey = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
