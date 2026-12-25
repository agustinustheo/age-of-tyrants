// Network battles without a network: several players in one process, with delay, lost messages and people dropping out.
// Everything that depends on chance or on the speed of this computer is held still, so a seed always gives the same run.
import { vi } from 'vitest';
import { World, type Building, type UnitId } from '@tyrants/sim';
import { Match, type Link, type Message, type RoomSettings } from '../../src/index.ts';
import { settle } from './pending.ts';

/** Chance from a seed, 0 up to 1. */
export const chance = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

export class FakeLink implements Link {
  id: string;
  on = true;
  hear: Link['hear'] = null;
  readonly piece = 2600;
  /** They only watch, so the server lets the host alone hear them. */
  readonly watches: boolean;
  private readonly air: Air;

  constructor(air: Air, id: string, watches = false) {
    this.watches = watches;
    this.air = air;
    this.id = id;
  }

  peers(): string[] {
    return this.on ? this.air.links.filter((l) => l.on).map((l) => l.id) : [];
  }

  up(): boolean {
    return this.on;
  }

  send(m: Message, _low = false, to?: readonly string[]): void {
    this.air.carry(this, JSON.stringify(m), to);
  }

  close(): void {
    this.on = false;
  }
}

/** Everyone's messages, delayed and sometimes lost. */
export class Air {
  readonly links: FakeLink[] = [];
  sent = 0;
  bytes = 0;
  /** The share of messages that get lost, 0 to 1. */
  loss: number;
  /** Characters in the largest message. */
  most = 0;
  private queue: { at: number; to: FakeLink; from: string; text: string }[] = [];
  private now = 0;
  private readonly lag: number;
  private readonly R: () => number;
  private readonly R2: () => number;
  /** Every message takes the same time, so that one more changes nothing for the others. */
  steady = false;
  /** Who the server believes to be the host. */
  host: (() => string | undefined) | null = null;

  constructor(lag: number, loss: number, seed: number) {
    this.lag = lag;
    this.loss = loss;
    this.R = chance(seed);
    this.R2 = chance(seed + 1000);
  }

  link(id: string, watches = false): FakeLink {
    const l = new FakeLink(this, id, watches);
    this.links.push(l);
    return l;
  }

  carry(from: FakeLink, text: string, only?: readonly string[]): void {
    this.sent++;
    this.bytes += text.length;
    this.most = Math.max(this.most, text.length);
    if (!from.on) {
      return;
    }
    for (const to of this.links) {
      if (to === from || !to.on || (only && !only.includes(to.id))) {
        continue;
      }
      if (from.watches && to.id !== this.host?.()) {
        continue;
      }
      // what happens to those who watch changes no chance for the players
      const R = to.watches || from.watches ? this.R2 : this.R;
      if (R() >= this.loss) {
        const at = this.now + this.lag * (this.steady ? 1 : 0.6 + R() * 0.8);
        this.queue.push({ at, to, from: from.id, text });
      }
    }
  }

  run(now: number): void {
    this.now = now;
    const due = this.queue.filter((q) => q.at <= now).sort((a, b) => a.at - b.at);
    this.queue = this.queue.filter((q) => q.at > now);
    for (const { to, from, text } of due) {
      if (to.on) {
        to.hear?.(from, JSON.parse(text));
      }
    }
  }
}

export interface Seated {
  key: string;
  link: FakeLink;
  m: Match;
  /** The world of the last battle, which stays when the match lets go of it. */
  world: World | null;
  notes: string[];
  says: string[];
  wait: string | null | undefined;
  /** Gone for good. */
  closed: boolean;
  /** Their browser cannot make the world. */
  broken?: boolean;
  failed: number;
}

export class Table {
  readonly air: Air;
  readonly players: Seated[] = [];
  private now = 0;
  private n = 0;

  constructor(lag: number, loss: number, seed: number) {
    this.air = new Air(lag, loss, seed);
    this.air.host = () => this.players.find((p) => p.m.host && p.link.on)?.link.id;
    vi.spyOn(Math, 'random').mockImplementation(chance(seed * 7 + 1));
  }

  seat(
    name: string,
    key: string,
    host: Partial<RoomSettings> | null,
    faction: 'iron' | 'jade' | 'sapphire' = 'iron',
    watches = false,
  ): Seated {
    const link = this.air.link(`p${++this.n}`, watches);
    // the match gets this very object, so a test may change it later
    const p: Omit<Seated, 'm'> = {
      key,
      link,
      world: null,
      notes: [],
      says: [],
      wait: null,
      closed: false,
      failed: 0,
    };
    const m = new Match(
      link,
      { name, key, faction, watches },
      {
        begin: (cfg, _slot, ready) => {
          if (p.broken) {
            throw new Error('no 3D');
          }
          p.world = ready ?? new World(cfg);
          p.world.ev.length = 0;
          return p.world;
        },
        failed: () => p.failed++,
        note: (t) => p.notes.push(t),
        say: (i, t) => p.says.push(`${i}:${t}`),
        wait: (t) => {
          p.wait = t;
        },
      },
      host,
    );
    const seated = Object.assign(p, { m });
    this.players.push(seated);
    return seated;
  }

  /** s seconds go by. */
  async go(s: number): Promise<void> {
    for (let i = 0; i < s * 20; i++) {
      this.now += 0.05;
      this.air.run(this.now);
      for (const p of this.players) {
        if (p.link.on || !p.closed) {
          p.m.tick(this.now, 1e9);
          if (p.world) {
            p.world.ev.length = 0;
          }
        }
      }
      await settle();
      await new Promise((r) => setImmediate(r));
    }
  }

  /** Someone closes the page for good. */
  close(p: Seated): void {
    p.link.close();
    p.closed = true;
    p.m.dead = true;
  }

  /** Takes them from the list of those who play. */
  forget(p: Seated): void {
    this.players.splice(this.players.indexOf(p), 1);
  }
}

/** Compares every checksum that two players both hold: how many agree, or 0 when one does not. */
export function agree(players: readonly Seated[]): number {
  let n = 0;
  for (const p of players) {
    for (const q of players) {
      if (p === q) {
        continue;
      }
      for (const [turn, sum] of p.m.sums) {
        const other = q.m.sums.get(turn);
        if (other !== undefined) {
          if (other !== sum) {
            return 0;
          }
          n++;
        }
      }
    }
  }
  return n;
}

export const world = (p: Seated): World => {
  if (!p.world) {
    throw new Error('no battle yet');
  }
  return p.world;
};
export const unitsOf = (p: Seated, type?: UnitId): number[] =>
  world(p)
    .units.filter((u) => u.owner === p.m.slot && !u.dead && (!type || u.type === type))
    .map((u) => u.id);
export const townOf = (p: Seated): Building | undefined =>
  world(p).blds.find((b) => b.owner === p.m.slot && b.type === 'tc');

/** Someone at the keyboard: gathers, trains, builds, marches about. */
export function busy(p: Seated, R: () => number): void {
  const w = world(p);
  const m = p.m;
  const T = townOf(p);
  if (!T || w.players[m.slot].dead) {
    return;
  }
  const k = (R() * 8) | 0;
  const V = unitsOf(p, 'villager');
  const near = w.ress.filter(
    (r) =>
      ['tree', 'berry', 'gold', 'stone'].includes(r.type) && Math.hypot(r.x - T.x, r.z - T.z) < 16,
  );
  const r = near[(R() * near.length) | 0];
  if (k < 3) {
    m.order(['train', [T.id], 'villager', 1]);
  } else if (k < 5 && r) {
    m.order(['smart', V.filter(() => R() < 0.3), r.x, r.z, r.id, 'line', false]);
  } else if (k === 5) {
    for (let i = 0; i < 20; i++) {
      const x = Math.round(T.x + (R() - 0.5) * 18);
      const z = Math.round(T.z + (R() - 0.5) * 18);
      if (w.canPlace('house', x, z, 0, m.slot)) {
        m.order(['place', 'house', 0, [x, z], V.slice(0, 2), false]);
        break;
      }
    }
  } else if (k === 6) {
    const x = T.x + (R() - 0.5) * 40;
    const z = T.z + (R() - 0.5) * 40;
    m.order(['move', unitsOf(p, 'flanker'), x, z, 'amove', 'line', false]);
  } else {
    m.order(['rally', [T.id], T.x + R() * 9, T.z + R() * 9, 0]);
  }
}
