// Finds what is worth seeing in a battle, and says how interesting it is. It reads the world and its events, and
// changes neither. The scores: about 15 to 40 for life in a town, 30 to 70 for armies on their way, 35 to 95 for
// fighting, and more than 85 for what decides the battle.
import type {
  Building,
  BuildingId,
  Entity,
  GameEvent,
  GatherType,
  Player,
  Point,
  Unit,
  UnitId,
  World,
} from '@tyrants/sim';
import { AGES, BUILDINGS, FACTIONS, LEADERS, TER, UNITS } from '@tyrants/sim';
import type { Crowd, Dot } from './crowds.ts';
import { crowds } from './crowds.ts';
import { an, does, listOf } from './names.ts';
import type { Story } from './story.ts';

/** Ticks after a blow in which someone still counts as fighting. */
const FRESH = 50;
/** Seconds a fight may pause and still be the same one. */
const PAUSE = 10;
/** A fight this large, or with this many dead, is marked on the chart at the end. */
const GREAT = { n: 14, lost: 10 };

const SEATS_OF_POWER: readonly BuildingId[] = ['tc', 'castle', 'wonder'];
/** Buildings nobody needs to see finished: they are seen while they are built. */
const PLAIN: readonly BuildingId[] = [
  'house',
  'farm',
  'palisade',
  'wall',
  'gate',
  'mill',
  'mining',
  'lumber',
];

const BOATS: readonly UnitId[] = ['fishingShip', 'transport'];

/** What villagers do at each thing, and how good it looks. */
const WORK: Record<GatherType, readonly [text: string, score: number]> = {
  tree: ['cut wood', 17],
  gold: ['dig for gold', 18],
  stone: ['break stone', 18],
  berry: ['pick berries', 18],
  farm: ['work the farms', 17],
  fish: ['catch fish', 22],
  carcass: ['bring in the hunt', 20],
};

interface Fight extends Point {
  key: string;
  who: number[];
  /** Seconds of battle: when it was last seen going on. */
  last: number;
  since: number;
  /** Where it was thickest at the last look. */
  heart?: Point;
  /** Most units in it at once, and how many fell. */
  most: number;
  lost: number;
}
interface March extends Point {
  key: string;
  p: number;
  last: number;
}
/** Something that has just happened. It can be shown until `until`, in seconds of battle. */
interface Moment {
  story: Story;
  until: number;
  /** The unit it is about, which may walk on. */
  unit?: number;
}
/** A large fight that is over, for the chart. */
export interface GreatFight extends Point {
  t: number;
  who: number[];
  lost: number;
}

interface Side {
  n: number;
  w: number;
  workers: number;
  buildings: number;
}

export const isSoldier = (u: Unit): boolean => {
  const c = UNITS[u.type].cat;
  return (
    c !== 'villager' &&
    c !== 'monk' &&
    c !== 'animal' &&
    u.type !== 'fishingShip' &&
    u.type !== 'transport'
  );
};
const isShip = (d: Dot): boolean => d.e?.k === 'u' && UNITS[d.e.type].cat === 'ship';
const most = (dots: readonly Dot[], is: (d: Dot) => boolean): boolean =>
  dots.filter(is).length * 2 > dots.length;
export const isWorker = (u: Unit): boolean => u.type === 'villager' || u.type === 'fishingShip';

/** What a unit is worth, by its price: a militia counts as one. */
const worth = new Map<UnitId, number>();
function worthOf(t: UnitId): number {
  let v = worth.get(t);
  if (v === undefined) {
    const { f = 0, w = 0, g = 0, s = 0 } = UNITS[t].cost;
    v = Math.max(0.5, Math.min(5, (f + w + g * 1.3 + s) / 85));
    worth.set(t, v);
  }
  return v;
}

/** Tiles around the middle in which a fight is one picture. */
const ROOM = 8;
/** Where a large crowd is thickest. It stays with the place it had, unless another is clearly thicker. */
function thickest(c: Crowd, before: Point | undefined): Point {
  let best = 0;
  let at: Point = c;
  const spots: Point[] = before ? [before, ...c.dots] : c.dots;
  for (const s of spots) {
    let [w, x, z] = [0, 0, 0];
    for (const d of c.dots) {
      const k = d.w * Math.max(0, 1 - far(d, s) / ROOM);
      w += k;
      x += d.x * k;
      z += d.z * k;
    }
    if (w > best) {
      best = s === before ? w * 1.35 : w;
      at = w ? { x: x / w, z: z / w } : at;
    }
  }
  return at;
}

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

export class Scout {
  /** Large fights that are over, since they were last taken. */
  readonly great: GreatFight[] = [];
  /** The middle of each town, also after it has fallen. */
  readonly home: Point[] = [];
  private readonly w: World;
  private fights: Fight[] = [];
  private marches: March[] = [];
  private moments: Moment[] = [];
  /** Quiet scenes of each player, looked up in turn. */
  private readonly scenes: Story[][] = [];
  private turn = 0;
  private n = 0;
  /** What each player has already built or trained once. */
  private readonly had: Set<string>[];

  constructor(w: World) {
    this.w = w;
    this.had = w.players.map(() => new Set());
    for (const b of w.blds) {
      if (b.done) {
        this.had[b.owner].add(b.type);
      }
    }
    for (const u of w.units) {
      this.had[u.owner].add(u.type);
    }
    this.findHomes();
    for (const p of w.players) {
      this.scenes[p.id] = p.id && !p.dead ? this.quiet(p) : [];
    }
  }

  /** What has happened, in the order it happened. */
  hear(news: readonly GameEvent[]): void {
    for (const e of news) {
      this.note(e);
    }
  }

  /** Everything worth seeing now. Twice in a second of battle is often enough. */
  look(): Story[] {
    const { w } = this;
    this.findHomes();
    const ps = w.players;
    // one town at a look is enough: nothing changes fast there
    this.turn = (this.turn % (ps.length - 1)) + 1;
    const p = ps[this.turn];
    this.scenes[p.id] = p.dead ? [] : this.quiet(p);
    this.moments = this.moments.filter((m) => m.until > w.time);
    return [
      ...this.lookForFights(),
      ...this.lookForMarches(),
      ...this.lookForHolds(),
      ...this.moments.flatMap((m) => this.tell(m) ?? []),
      ...this.scenes.flat(),
    ];
  }

  private findHomes(): void {
    const sums = this.w.players.map(() => ({ x: 0, z: 0, n: 0 }));
    for (const b of this.w.blds) {
      const s = sums[b.owner];
      const n = b.type === 'tc' ? 12 : BUILDINGS[b.type].wall ? 0 : 1;
      s.x += b.x * n;
      s.z += b.z * n;
      s.n += n;
    }
    sums.forEach((s, p) => {
      if (s.n) {
        this.home[p] = { x: s.x / s.n, z: s.z / s.n };
      }
    });
    this.home[0] ??= { x: this.w.N / 2, z: this.w.N / 2 };
  }

  // ---- moments
  private add(
    story: Omit<Story, 'key' | 'n' | 'heat'> & Partial<Story>,
    seconds: number,
    unit?: number,
  ): void {
    this.moments.push({
      story: { key: `${story.kind}:${++this.n}`, n: 1, heat: 0, ...story },
      until: this.w.time + seconds,
      ...(unit && { unit }),
    });
  }

  private tell(m: Moment): Story | null {
    if (!m.unit) {
      return m.story;
    }
    const u = this.w.getUnit(m.unit);
    return u && !u.inside ? { ...m.story, x: u.x, z: u.z } : null;
  }

  private note(e: GameEvent): void {
    const ps = this.w.players;
    switch (e.t) {
      case 'age': {
        const p = ps[e.p];
        const at = this.home[e.p];
        if (at && !p.dead) {
          const text = does(p, `reaches the ${AGES[p.age]}`, `reach the ${AGES[p.age]}`);
          this.add({ kind: 'age', ...at, r: 7, who: [e.p], score: 42 + p.age * 3, text }, 40);
        }
        break;
      }
      case 'built':
        this.finished(ps[e.p], e.type, e);
        break;
      case 'trained':
        this.arrived(ps[e.p], e.type, e.id, e);
        break;
      case 'die':
        if (e.owner) {
          this.loss(e, 1);
        }
        break;
      case 'ruin':
        this.ruined(e.type, e.owner, e.done, e);
        break;
      case 'defeat': {
        const p = ps[e.p];
        this.moments = this.moments.filter((m) => m.story.who[0] !== e.p);
        const text = does(p, 'is defeated', 'are defeated');
        const at = this.home[e.p];
        this.add({ kind: 'defeat', ...at, r: 8, who: [e.p], score: 93, text, heat: 2 }, 12);
        break;
      }
      case 'converted': {
        const text = `${does(ps[e.p], 'converts', 'convert')} a unit of ${ps[e.old].name}`;
        if (e.old) {
          this.add({ kind: 'first', x: e.x, z: e.z, r: 3, who: [e.p, e.old], score: 34, text }, 8);
        }
        break;
      }
      case 'relic':
        this.add(
          {
            kind: 'relic',
            x: e.x,
            z: e.z,
            r: 4,
            who: [e.p],
            score: 33,
            text: does(ps[e.p], 'brings a relic home', 'bring a relic home'),
          },
          14,
        );
        break;
    }
  }

  private finished(p: Player, type: BuildingId, at: Point): void {
    const had = this.had[p.id];
    const first = !had.has(type);
    had.add(type);
    const d = BUILDINGS[type];
    const big = type === 'wonder' ? 90 : type === 'castle' ? 46 : type === 'tc' ? 42 : 0;
    if (!big && (!first || PLAIN.includes(type))) {
      return;
    }
    const text = first && !big ? `its first ${d.name}` : an(d.name);
    this.add(
      {
        kind: 'built',
        x: at.x,
        z: at.z,
        r: d.size + 1,
        who: [p.id],
        score: big || 31,
        text: does(p, `finishes ${text}`, `finish ${text.replace('its', 'their')}`),
      },
      type === 'wonder' ? 60 : 24,
    );
  }

  private arrived(p: Player, type: UnitId, id: number, at: Point): void {
    const had = this.had[p.id];
    const d = UNITS[type];
    if (had.has(type) || d.cat === 'villager' || d.cat === 'infantry') {
      return;
    }
    had.add(type);
    const unique = type === FACTIONS[p.faction].unique;
    this.add(
      {
        kind: 'first',
        x: at.x,
        z: at.z,
        r: 2.5,
        who: [p.id],
        score: unique ? 45 : BOATS.includes(type) ? 24 : d.r > 0.6 || d.cat === 'air' ? 37 : 32,
        text: does(p, `trains its first ${d.name}`, `train their first ${d.name}`),
      },
      14,
      id,
    );
  }

  private ruined(type: BuildingId, owner: number, done: boolean, at: Point): void {
    this.loss(at, 2);
    if (done && SEATS_OF_POWER.includes(type) && !this.w.players[owner].dead) {
      const text = `${BUILDINGS[type].name} of ${this.w.players[owner].name} falls`;
      const score = type === 'wonder' ? 95 : 78;
      const { x, z } = at;
      this.add({ kind: 'fall', x, z, r: 6, who: [owner], score, text: `A ${text}`, heat: 2 }, 5);
    }
  }

  /** Counts for the fight it happened in. */
  private loss(at: Point, n: number): void {
    const f = this.fights.find((q) => far(q, at) < 16);
    if (f) {
      f.lost += n;
    }
  }

  // ---- fighting
  /** Whom this unit is striking at, if it is close enough to strike. */
  private strikes(u: Unit): Entity | null {
    const o = u.ord;
    const id = o?.t === 'attack' || o?.t === 'convert' ? o.id : u.tgt;
    const t = id ? this.w.get(id) : undefined;
    if (!t || t.k === 'r' || !t.owner || !this.w.foe(u.owner, t.owner)) {
      return null;
    }
    const reach = (UNITS[u.type].range ?? 0) + t.r + 2.5;
    return u.sw >= 0 || far(u, t) < reach ? t : null;
  }

  private lookForFights(): Story[] {
    const { w } = this;
    const dots: Dot[] = [];
    for (const u of w.units) {
      if (!u.owner || u.inside || u.dead) {
        continue;
      }
      if (w.tick - (u.lastHit ?? -999) < FRESH || this.strikes(u)) {
        dots.push({ x: u.x, z: u.z, w: worthOf(u.type), p: u.owner, e: u });
      }
    }
    for (const b of w.blds) {
      if (w.tick - (b.lastHit ?? -999) < FRESH) {
        const n = SEATS_OF_POWER.includes(b.type) ? 4 : BUILDINGS[b.type].size > 1 ? 1.2 : 0.4;
        dots.push({ x: b.x, z: b.z, w: n, p: b.owner, e: b });
      }
    }
    const out: Story[] = [];
    const known = this.fights;
    for (const c of crowds(dots, 6)) {
      const teams = new Set(c.dots.map((d) => w.players[d.p].team));
      if (teams.size > 1) {
        out.push(this.fight(c));
      }
    }
    for (const f of known) {
      if (w.time - f.last > PAUSE) {
        this.fights.splice(this.fights.indexOf(f), 1);
        if (f.most >= GREAT.n || f.lost >= GREAT.lost) {
          const t = (f.since + f.last) / 2;
          this.great.push({ x: f.x, z: f.z, t, who: f.who, lost: f.lost });
        }
      }
    }
    return out;
  }

  /** The fight that was going on here, or a new one. */
  private known(c: Crowd, who: number[], n: number): Fight {
    const { time } = this.w;
    let f = this.fights
      .filter(
        (q) =>
          q.last < time && far(q, c) < Math.max(14, c.r + 7) && q.who.some((p) => who.includes(p)),
      )
      .sort((a, b) => far(a, c) - far(b, c))[0];
    if (!f) {
      const key = `fight:${++this.n}`;
      f = { key, x: c.x, z: c.z, who, last: time, since: time, most: 0, lost: 0 };
      this.fights = [...this.fights, f];
    }
    f.x = c.x;
    f.z = c.z;
    f.last = time;
    f.who = [...new Set([...f.who, ...who])];
    f.most = Math.max(f.most, n);
    return f;
  }

  private fight(c: Crowd): Story {
    const { w } = this;
    const sides = new Map<number, Side>();
    let great: Building | null = null;
    for (const d of c.dots) {
      const s = sides.get(d.p) ?? { n: 0, w: 0, workers: 0, buildings: 0 };
      sides.set(d.p, s);
      s.w += d.w;
      if (d.e?.k === 'b') {
        s.buildings++;
        if (SEATS_OF_POWER.includes(d.e.type)) {
          great = d.e;
        }
      } else {
        s.n++;
        s.workers += d.e && isWorker(d.e) ? 1 : 0;
      }
    }
    const n = [...sides.values()].reduce((a, s) => a + s.n, 0);
    const ground = this.ownerOf(c, sides);
    /** The strongest first, but whoever defends their town comes after the attackers. */
    const who = [...sides.keys()].sort((a, b) => {
      const home = Number(a === ground) - Number(b === ground);
      return home || (sides.get(b)?.w ?? 0) - (sides.get(a)?.w ?? 0);
    });
    const f = this.known(c, who, n);
    const strong = (team: number, mine: boolean) =>
      [...sides].reduce((a, [p, s]) => a + ((w.players[p].team === team) === mine ? s.w : 0), 0);
    const team = w.players[who[0]].team;
    const [a, b] = [strong(team, true), strong(team, false)];
    /** 1 when both are as strong. A slaughter is worth less than a battle. */
    const even = Math.sqrt(Math.min(a, b) / Math.max(a, b, 0.1));
    let score = (8 + 15 * Math.log2(1 + c.w)) * (0.74 + 0.26 * even);
    let kind: Story['kind'] = 'fight';
    let text: string;
    const foe = who.find((p) => w.foe(who[0], p)) ?? who[1];
    const [A, B] = [w.players[who[0]], w.players[foe]];
    const d = ground ? sides.get(ground) : undefined;
    if (ground && d && who[0] !== ground) {
      const P = w.players[ground];
      const own = w.blds.filter((q) => q.owner === ground && !BUILDINGS[q.type].wall);
      const last = w.time > 480 && (P.pop <= 8 || own.length <= 4);
      if (last) {
        kind = 'stand';
        score += 14;
        text = `The last stand of ${P.name}`;
      } else if (great && great.owner === ground) {
        kind = 'siege';
        score += great.type === 'wonder' ? 30 : 9;
        text = `${does(A, 'attacks', 'attack')} a ${BUILDINGS[great.type].name} of ${P.name}`;
      } else if (d.workers >= 2 && d.workers * 2 > d.n) {
        kind = 'raid';
        score += 9;
        text = `${does(A, 'raids', 'raid')} the villagers of ${P.name}`;
      } else {
        text = `${does(A, 'attacks', 'attack')} ${P.name}`;
      }
    } else {
      const names = who.map((p) => w.players[p].name);
      const sea = most(c.dots, (d) => this.overWater(d));
      text =
        n >= 12
          ? `Battle${sea ? ' at sea' : ''} between ${listOf(names)}`
          : `${does(A, 'fights', 'fight')} ${listOf([B, ...who.slice(1).map((p) => w.players[p])].filter((q, i, l) => q !== A && l.indexOf(q) === i).map((q) => q.name))}${sea ? ' at sea' : ''}`;
    }
    const { key } = f;
    // the middle of a battle around a whole town can be an empty square
    const wide = c.r > ROOM;
    f.heart = wide ? thickest(c, f.heart) : undefined;
    const at = f.heart ?? c;
    return {
      key,
      kind,
      x: at.x,
      z: at.z,
      r: wide ? ROOM + 1 : Math.max(3, c.r + 1),
      who,
      score: Math.min(96, score),
      text,
      heat: 2,
      n,
    };
  }

  /** Whose town this is, among those who fight here. */
  private ownerOf(c: Crowd, sides: ReadonlyMap<number, Side>): number {
    let owner = 0;
    let d = 13;
    for (const b of this.w.blds) {
      if (sides.has(b.owner) && !BUILDINGS[b.type].wall && b.type !== 'farm') {
        const D = far(b, c);
        if (D < d) {
          d = D;
          owner = b.owner;
        }
      }
    }
    return owner;
  }

  // ---- armies on their way
  private lookForMarches(): Story[] {
    const { w } = this;
    const going = new Map<number, Dot[]>();
    const out: Story[] = [];
    for (const u of w.units) {
      const o = u.ord;
      if (!u.owner || u.inside || u.dead || !o) {
        continue;
      }
      if (u.relic) {
        const text = does(w.players[u.owner], 'carries a relic home', 'carry a relic home');
        const { x, z, owner } = u;
        const key = `relic:${u.id}`;
        out.push({ key, kind: 'relic', x, z, r: 3, who: [owner], score: 30, text, heat: 0, n: 1 });
      }
      const cargo = u.type === 'transport' ? (u.gar?.length ?? 0) : 0;
      if (cargo > 2 && (o.t === 'unload' || o.t === 'move')) {
        out.push(this.sail(u, cargo, o));
      } else if (
        o.t === 'amove' &&
        isSoldier(u) &&
        u.mv &&
        w.tick - (u.lastHit ?? -999) > FRESH &&
        far(u, o) > 5 &&
        far(u, this.home[u.owner]) > 11
      ) {
        const L = going.get(u.owner) ?? [];
        L.push({ x: u.x, z: u.z, w: worthOf(u.type), p: u.owner, e: u });
        going.set(u.owner, L);
      }
    }
    for (const L of going.values()) {
      for (const c of crowds(L, 6)) {
        if (c.dots.length > 3 && c.w > 4) {
          const s = this.march(c);
          if (s) {
            out.push(s);
          }
        }
      }
    }
    this.marches = this.marches.filter((m) => w.time - m.last < 6);
    return out;
  }

  private march(c: Crowd): Story | null {
    const { w } = this;
    const [{ p, e }] = c.dots;
    const o = e?.k === 'u' ? e.ord : null;
    if (!o || o.t !== 'amove') {
      return null;
    }
    const near = this.nearestFoe(p, c);
    if (!near) {
      return null;
    }
    const foe = this.nearestFoe(p, o, true)?.owner ?? near.owner;
    const speed = Math.min(...c.dots.map((d) => (d.e?.k === 'u' ? w.S(d.e).speed : 1)));
    const D = far(near, c);
    const eta = Math.max(0, (D - c.r - 5) / speed);
    let m = this.marches.find((q) => q.p === p && q.last < w.time && far(q, c) < 12);
    if (!m) {
      m = { key: `march:${++this.n}`, p, x: 0, z: 0, last: 0 };
      this.marches.push(m);
    }
    m.x = c.x;
    m.z = c.z;
    m.last = w.time;
    // close to the enemy the camera looks ahead, so that both are in the picture when they meet
    const ahead = Math.min(6, D * 0.45) * Math.max(0, 1 - eta / 14);
    const n = c.dots.length;
    return {
      key: m.key,
      kind: 'march',
      x: c.x + ((near.x - c.x) / (D || 1)) * ahead,
      z: c.z + ((near.z - c.z) / (D || 1)) * ahead,
      r: Math.max(3, c.r + 1 + ahead * 0.7),
      who: [p, foe],
      score: Math.min(76, 20 + 6.5 * Math.log2(1 + c.w) + 22 * Math.max(0, 1 - eta / 26)),
      text: this.onTheWay(c, w.players[p], w.players[foe]),
      heat: 1,
      n,
      eta,
    };
  }

  /** Ships sail, and flyers and swimmers do not march over the water. */
  private onTheWay({ dots }: Crowd, p: Player, foe: Player): string {
    if (most(dots, isShip)) {
      return `The fleet of ${p.name} sails against ${foe.name}`;
    }
    return most(dots, (d) => this.overWater(d))
      ? `${does(p, 'crosses', 'cross')} the water to attack ${foe.name}`
      : `${does(p, 'marches', 'march')} on ${foe.name}`;
  }

  private overWater({ x, z }: Point): boolean {
    const { map, N } = this.w;
    return map.ter[Math.floor(z) * N + Math.floor(x)] === TER.WATER;
  }

  private sail(u: Unit, n: number, to: Point): Story {
    const { w } = this;
    const near = this.nearestFoe(u.owner, to);
    const attack = near && far(near, to) < 20 && w.cargo(u).some(isSoldier);
    const p = w.players[u.owner];
    return {
      key: `sail:${u.id}`,
      kind: 'sail',
      x: u.x,
      z: u.z,
      r: 4,
      who: attack ? [p.id, near.owner] : [p.id],
      score: attack ? 48 : 32,
      text: attack
        ? `${does(p, 'sails', 'sail')} for the shore of ${w.players[near.owner].name}`
        : does(p, 'sends settlers across the water', 'send settlers across the water'),
      heat: attack ? 1 : 0,
      n,
    };
  }

  /** The nearest enemy building, or soldier who stands in the way. */
  private nearestFoe(p: number, at: Point, buildings = false): (Point & { owner: number }) | null {
    const { w } = this;
    let best: (Point & { owner: number }) | null = null;
    let d = 1e9;
    for (const b of w.blds) {
      if (w.foe(p, b.owner) && !BUILDINGS[b.type].wall) {
        const D = far(b, at);
        if (D < d) {
          d = D;
          best = b;
        }
      }
    }
    if (!buildings) {
      for (const u of w.units) {
        if (u.owner && !u.inside && w.foe(p, u.owner) && isSoldier(u)) {
          const D = far(u, at);
          if (D < d) {
            d = D;
            best = u;
          }
        }
      }
    }
    return best;
  }

  // ---- who is about to win without fighting
  private lookForHolds(): Story[] {
    const { w } = this;
    return Object.entries(w.hold).flatMap(([k, left]) => {
      const p = w.players[parseInt(k, 10)];
      const relics = k.endsWith('relics');
      const at = w.blds
        .filter((b) => b.owner === p.id && (relics ? b.relics > 0 : b.type === 'wonder'))
        .sort((a, b) => b.relics - a.relics)[0];
      return at
        ? [
            {
              key: `hold:${k}`,
              kind: 'hold' as const,
              x: at.x,
              z: at.z,
              r: relics ? 5 : 6,
              who: [p.id],
              score: left < 25 ? 97 : 58 + (1 - left / 200) * 25,
              text: relics
                ? does(p, 'holds every relic', 'hold every relic')
                : does(p, 'guards a Wonder', 'guard a Wonder'),
              heat: 1 as const,
              n: 1,
            },
          ]
        : [];
    });
  }

  // ---- life in a town
  private quiet(p: Player): Story[] {
    const { w } = this;
    const home = this.home[p.id];
    if (!home) {
      return [];
    }
    const out: Story[] = [];
    const add = (
      key: string,
      kind: Story['kind'],
      at: Point,
      r: number,
      score: number,
      text: string,
    ) =>
      out.push({
        key: `${p.id}:${key}`,
        kind,
        x: at.x,
        z: at.z,
        r,
        who: [p.id],
        score,
        text,
        heat: 0,
        n: 1,
      });
    const start = w.time < (w.players.length - 1) * 14; // everyone is introduced first
    add(
      'town',
      'town',
      home,
      start ? 5 : 8,
      start ? 36 : 15,
      start ? `${p.name}, led by ${LEADERS[p.faction]}` : `The town of ${p.name}`,
    );
    const at = new Map<GatherType | 'hunt', Dot[]>();
    const idle: Dot[] = [];
    for (const u of w.units) {
      if (u.owner !== p.id || u.inside || u.dead) {
        continue;
      }
      const o = u.ord;
      if (isWorker(u)) {
        const prey = o?.t === 'attack' && w.get(o.id)?.owner === 0;
        const what = o?.t === 'gather' ? o.res : prey ? 'hunt' : null;
        if (what) {
          const L = at.get(what) ?? [];
          L.push({ x: u.x, z: u.z, w: 1, p: p.id, e: u });
          at.set(what, L);
        }
      } else if (isSoldier(u) && !o) {
        idle.push({ x: u.x, z: u.z, w: worthOf(u.type), p: p.id });
      }
    }
    for (const [what, L] of at) {
      const [c] = crowds(L, 5);
      const n = c.dots.length;
      if (n > 1) {
        const [text, score] = what === 'hunt' ? (['hunt', 23] as const) : WORK[what];
        const r = Math.min(7, Math.max(2.5, c.r + 1));
        const who = c.dots.some((d) => d.e?.type === 'fishingShip') ? 'Boats' : 'Villagers';
        add(what, 'work', c, r, score + Math.min(6, n * 0.6), `${who} of ${p.name} ${text}`);
      }
    }
    const [army] = crowds(idle, 5);
    if (army && army.dots.length > 5) {
      const score = 19 + Math.min(12, army.w * 0.6);
      const text = does(p, 'gathers an army', 'gather an army');
      add('muster', 'muster', army, Math.min(8, Math.max(3, army.r + 1)), score, text);
    }
    for (const b of w.blds) {
      if (b.owner === p.id && !b.done && w.tick - (b.wt ?? -999) < 40) {
        const s = this.siteScore(p, b);
        if (s) {
          const name = an(BUILDINGS[b.type].name);
          const text = does(p, `builds ${name}`, `build ${name}`);
          add(`site${b.id}`, 'build', b, b.w / 2 + 2, s, text);
        }
      }
    }
    return out;
  }

  private siteScore(p: Player, b: Building): number {
    switch (b.type) {
      case 'wonder':
        return 44 + b.prog * 20;
      case 'castle':
        return 34;
      case 'tc':
        return 30;
      case 'farm':
      case 'palisade':
      case 'wall':
      case 'gate':
        return 0;
      case 'house':
        return this.had[p.id].has('house') ? 0 : 27;
      default:
        return this.had[p.id].has(b.type) ? 19 : 26;
    }
  }

  /** The end, where it was decided. */
  end(at: Point, who: number[], text: string): Story {
    return {
      key: 'end',
      kind: 'end',
      x: at.x,
      z: at.z,
      r: 7,
      who,
      score: 100,
      text,
      heat: 2,
      n: 1,
    };
  }
}
