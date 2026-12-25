// A battle between people. Everyone runs the same simulation. One player's game, the host, gathers the orders of all
// players into numbered turns and sends them out; everybody plays the same turns, so only orders cross the network.
// It knows nothing about the page or the kind of connection: a Link carries the messages.
//
// - Messages may be lost, repeated or late: turns are asked for again, and orders are sent until they come back in a turn.
// - Every 16 turns each player reports a checksum. Whoever differs from the host is sent the host's whole state.
// - When the host goes, the first player left in the list takes over. When anyone goes, a computer minds the town
//   until they return, even from a reloaded page.
//
// This file holds the state and what the page calls. The rules are beside it: room.ts (before the battle), seats.ts
// (who comes and goes), turns.ts (orders), repair.ts (putting someone back in step), clock.ts (time)
// and watching.ts (those who only watch).
import type { BattleConfig, FactionId, World } from '@tyrants/sim';
import { DT } from '@tyrants/sim';
import type { Link } from '../link/types.ts';
import type {
  Lobby,
  MatchCommand,
  Message,
  RoomSettings,
  Seat,
  SentOrder,
  Speed,
  Turn,
  TurnOrder,
} from '../messages/match.ts';
import { tick } from './clock.ts';
import { hear } from './hear.ts';
import {
  addComputer,
  backToRoom,
  changeSettings,
  editComputer,
  openRoom,
  removeSeat,
  startBattle,
  updateMe,
  whyNotStart,
} from './room.ts';
import { locksOf, tagOf } from './proof.ts';
import { giveOrder } from './turns.ts';
import type { Lookout, Service } from './watching.ts';
import { newLookout, newService } from './watching.ts';

/** The player at this page. */
export interface Who {
  name: string;
  /** Secret. It proves who owns a seat after a reload. It never leaves this page. */
  key: string;
  faction: FactionId;
  /** Side, 0 for the first free one. */
  team: number;
  ready: boolean;
  /** They only watch: see watching.ts. */
  watches?: boolean;
}

/** What the match tells the page. */
export interface MatchEvents {
  /** The room has changed. */
  room?(m: Match): void;
  /** The battle begins: make its world. Someone who comes to watch has slot 0, and maybe a world that is `ready`. */
  begin(cfg: BattleConfig, slot: number, ready?: World): World;
  note?(text: string, warn?: boolean): void;
  say?(player: number, text: string): void;
  /** Why nothing moves, or null. */
  wait?(text: string | null): void;
  /** Paused, resumed or repaired. */
  state?(m: Match): void;
  /** The world could not be made, so this player is not in the battle. */
  failed?(why: unknown): void;
  /** Something went wrong that the match lives with, like a message that cannot be read. */
  fault?(e: unknown, where: string): void;
  /** Two players no longer have the same battle, or this one has fallen far behind. It is being repaired. */
  drift?(d: Drift): void;
}

export interface Drift {
  /** 'found' for the host who noticed, 'repaired' for the player who got the host's state, 'watched' for a viewer. */
  what: 'found' | 'repaired' | 'watched';
  turn: number;
  /** Turns the repair skipped for this player. None or a few mean that the battles really differed. */
  behind: number;
}

/** A state on its way to someone, in pieces. */
export interface Parcel {
  n: number;
  to: number[];
  d: string[];
}
/** A state coming in. */
export interface Incoming {
  n: number;
  d: (string | null)[];
  got: number;
}
/** How far another player is, as the host last heard. */
export interface Progress {
  at: number;
  top: number;
  t: number;
}

type Timer = 'lob' | 'hi' | 'pend' | 'need' | 'ack' | 'snap' | 'piece';

export class Match {
  readonly link: Link;
  readonly who: Who;
  readonly tag: string;
  /** See proof.ts. The last one is the first to be used. */
  readonly locks: readonly string[];
  readonly on: MatchEvents;
  /** This page only watches. */
  readonly watches: boolean;
  readonly lookout: Lookout = newLookout();
  host: boolean;
  /** The world while a battle runs. */
  w: World | null = null;
  /** This player's number, 0 before the battle. */
  slot = 0;
  lob: Lobby | null = null;
  /** Why there is no seat here for this player. */
  refused: string | null = null;
  /** This page is too old for the map of the room. */
  outdated = false;
  /** They left for good. */
  dead = false;
  /** Seconds, from the last tick. */
  now = 0;
  last: number | undefined;
  /** When each repeated thing was last done. */
  t: Partial<Record<Timer, number>> = {};
  /** The number of this player's last order. It starts from the clock, so that it also goes up after a reload. */
  q = Date.now();
  /** The connection id at the last tick. */
  was: string | null | undefined;
  /** When the battle began here. */
  born: number | null = null;
  seed: number | undefined;
  /** Seed of the battle this player has just left. */
  stale: number | undefined;
  /** When the host was first missed, or 0. */
  lost = 0;
  /** When a lost connection was last made again. */
  since = -1e9;
  /** What opened the lock when this player last asked for their seat. */
  shown = '';
  /** Since when another page has been sitting in this player's seat, or 0. */
  twin = 0;
  /** Since when this player has been far behind, or 0. */
  behind = 0;
  /** The last thing said about waiting. */
  waits: string | null | undefined;
  /** Repairs asked for by the host, and made here. */
  drift: number | undefined;
  resynced: number | undefined;

  // ---- the battle that runs. fresh() starts all of this again
  /** Turns by number: from `base`, with all of them up to `top`. `pos` is the next to play, `max` the last heard of. */
  log!: Map<number, Turn>;
  base!: number;
  pos!: number;
  top!: number;
  max!: number;
  /** Ticks left of the turn that is being played. */
  left!: number;
  /** Seconds to play, and for the host seconds to give out. */
  acc!: number;
  hacc!: number;
  /** Orders the host has not confirmed. */
  pend!: SentOrder[];
  /** Host: orders for the next turn. */
  inbox!: TurnOrder[];
  /** The last order number from each player, as the host has it and as the turns show. */
  inq!: Record<number, number>;
  seenq!: Record<number, number>;
  /** Checksums by turn. */
  sums!: Map<number, number>;
  /** Host: how far everyone is. */
  st!: Record<number, Progress>;
  /** The turn of the last repair. */
  synced!: number;
  snap!: Incoming | null;
  /** States that came in broken, one after the other. */
  spoilt!: number;
  /** What has been said, by player and order number, so that nothing is shown twice. */
  said!: Set<string>;
  blob!: Parcel | null;
  /** Waiting for a state from the host. */
  halt!: boolean;
  /** Who paused the battle. */
  paused!: string | null;
  /** Since when a new host has been asking for turns it may have missed. */
  elect!: number;
  /** Since when each player has been gone. */
  gone!: Record<number, number>;
  speed!: Speed;
  /** Host: the speed for coming turns, 0 for no change. */
  pace!: Speed | 0;
  /** Host: no turns, because of a pause. */
  hush!: boolean;
  /** When each player was last repaired. */
  cool!: Record<number, number>;
  /** Host: what goes to those who watch. */
  service!: Service;

  constructor(
    link: Link,
    who: Pick<Who, 'name' | 'key' | 'faction' | 'watches'>,
    on: MatchEvents,
    host?: Partial<Record<keyof RoomSettings, unknown>> | null,
  ) {
    this.link = link;
    this.who = { team: 0, ready: false, ...who };
    this.tag = tagOf(who.key);
    this.locks = locksOf(who.key);
    this.on = on;
    this.watches = !!who.watches;
    this.host = !!host && !this.watches;
    this.fresh();
    link.hear = (from, m) => {
      try {
        hear(this, from, m);
      } catch (e) {
        this.fault(e, 'a message from another player');
      }
    };
    if (host && this.host) {
      this.lob = openRoom(this, host);
    }
  }

  fresh(): void {
    this.log = new Map();
    this.pos = 0;
    this.top = 0;
    this.max = -1;
    this.base = 0;
    this.left = 0;
    this.acc = 0;
    this.hacc = 0;
    this.pend = [];
    this.inbox = [];
    this.inq = {};
    this.seenq = {};
    this.sums = new Map();
    this.st = {};
    this.synced = -1;
    this.snap = null;
    this.spoilt = 0;
    this.said = new Set();
    this.blob = null;
    this.halt = false;
    this.paused = null;
    this.elect = 0;
    this.gone = {};
    this.speed = 1.5;
    this.pace = 0;
    this.hush = false;
    this.cool = {};
    this.service = newService();
  }

  get playing(): boolean {
    return !!this.w;
  }

  seat(i = this.slot): Seat | undefined {
    return this.lob?.seats[i - 1];
  }

  /** Is that connection in the room? */
  here(p: string | undefined): boolean {
    return p !== undefined && this.link.peers().includes(p);
  }

  /** True at most once every s seconds. */
  every(k: Timer, s: number): boolean {
    if (this.now - (this.t[k] ?? -1e9) < s) {
      return false;
    }
    this.t[k] = this.now;
    return true;
  }

  fault(e: unknown, where: string): void {
    if (this.on.fault) {
      this.on.fault(e, where);
    } else {
      console.warn(`Trouble with ${where}`, e);
    }
  }

  send(m: Message, low = false): void {
    this.link.send(m, low);
  }

  /** The room has changed: tell the others soon, and the page now. */
  changed(): void {
    this.t.lob = -1e9;
    this.on.room?.(this);
  }

  // ---- the room before the battle
  me(o: Partial<Pick<Who, 'name' | 'faction' | 'team' | 'ready'>>): void {
    updateMe(this, o);
  }

  set(o: Partial<Record<keyof RoomSettings, unknown>>): void {
    changeSettings(this, o);
  }

  computer(): void {
    addComputer(this);
  }

  edit(i: number, o: { faction?: unknown; team?: unknown; level?: unknown }): void {
    editComputer(this, i, o);
  }

  remove(i: number): void {
    removeSeat(this, i);
  }

  /** Why the battle cannot start yet, or null. */
  why(): string | null {
    return this.lob && whyNotStart(this.lob);
  }

  start(): void {
    startBattle(this);
  }

  /** Back to the room for another battle. */
  again(): void {
    backToRoom(this);
  }

  leave(): void {
    if (!this.watches) {
      this.send({ t: 'bye' });
    }
    const l = this.link;
    setTimeout(() => l.close(), 250);
    this.w = null;
    this.dead = true;
  }

  // ---- the battle
  /** An order from this player. It takes effect when it comes back in a turn. */
  order(c: MatchCommand): void {
    giveOrder(this, c);
  }

  /** Call this often. now is in seconds, budget the milliseconds it may spend on catching up. */
  tick(now: number, budget = 14): void {
    tick(this, now, budget);
  }

  /** How far the picture is between two ticks, 0 to 1. */
  get alpha(): number {
    return this.paused || this.halt ? 1 : Math.min(1, this.acc / DT);
  }
}
