// A normal person at the keyboard, for measuring the game: one decision every few seconds, a few orders with each, and
// things overlooked now and then. They give the same orders the page gives, know only what their player has seen, and
// always play the same from the same seed.
//   const ana = new Person(1, { seed: 5 });
//   for (;;) { ana.play(w); w.step(); w.ev.length = 0; }
import type {
  Building,
  BuildingId,
  Command,
  Entity,
  Player,
  Point,
  ResourceKey,
  SolidResource,
  TechId,
  Unit,
  UnitId,
  World,
} from '../../src/index.ts';
import { BUILDINGS, findPlace, UNITS } from '../../src/index.ts';

export interface Habits {
  seed?: number;
  /** Seconds between two decisions. */
  every?: number;
  /** Most orders with one decision. With 2 every 4 seconds that is at most 30 a minute. */
  hands?: number;
  /** How likely they notice something that needs doing when they look around, 0 to 1. */
  eye?: number;
  /** Villagers they want. */
  villagers?: number;
  /** Soldiers they wait for before they attack. */
  army?: number;
  /** Seconds before which they do not think of attacking. */
  peace?: number;
  /**
   * What they leave to the game: nothing, or villagers who work by themselves and buildings that keep training.
   * 'only' is somebody who turns those on, builds houses, and does nothing else.
   */
  tools?: boolean | 'only';
}

const USUAL: Required<Habits> = {
  seed: 1,
  every: 4,
  hands: 2,
  eye: 0.5,
  villagers: 40,
  army: 24,
  peace: 600,
  tools: false,
};
const KEYS: readonly ResourceKey[] = ['f', 'w', 'g', 's'];
const DUG = { w: 'tree', g: 'gold', s: 'stone' } as const;
/** How they would like to spread their villagers, by age. */
const SPREAD: readonly Record<ResourceKey, number>[] = [
  { f: 0.62, w: 0.38, g: 0, s: 0 },
  { f: 0.5, w: 0.3, g: 0.2, s: 0 },
  { f: 0.45, w: 0.25, g: 0.22, s: 0.08 },
  { f: 0.45, w: 0.25, g: 0.25, s: 0.05 },
];
const NEXT_AGE: readonly TechId[] = ['age1', 'age2', 'age3'];
/** Villagers with which they go for the next age. */
const AGE_AT = [18, 26, 34];
/** Technologies they remember to look for. */
const WANTED: readonly TechId[] = [
  'loom',
  'axe1',
  'farm1',
  'wheelbarrow',
  'gold1',
  'forge1',
  'arrow1',
  'mail1',
  'axe2',
  'farm2',
  'handcart',
];

const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const keyOf = (res: string): ResourceKey =>
  res === 'tree' ? 'w' : res === 'gold' ? 'g' : res === 'stone' ? 's' : 'f';
const nearest = <T extends Point>(list: readonly T[], to: Point): T | undefined =>
  list.reduce<T | undefined>((a, b) => (a && away(a, to) <= away(b, to) ? a : b), undefined);
const isSoldier = (u: Unit): boolean =>
  !['villager', 'monk', 'animal', 'ship'].includes(UNITS[u.type].cat);

/** What they see when they look around. */
interface View {
  w: World;
  p: Player;
  home: Building | undefined;
  /** Finished or not. */
  blds: Building[];
  villagers: Unit[];
  /** Without the one who scouts. */
  soldiers: Unit[];
  /** Villagers on each resource. */
  by: Record<ResourceKey, number>;
}

export class Person {
  readonly pid: number;
  /** Orders given so far. */
  orders = 0;
  protected readonly habits: Required<Habits>;
  private s: number;
  private at = 0;
  private scouted = 0;
  private defended = -99;
  private attacked = -99;
  private attacking = false;
  private rallied = -99;
  /** Kinds of building there was no room for, and when to try again. */
  private readonly later: Partial<Record<BuildingId, number>> = {};

  constructor(pid: number, habits: Habits = {}) {
    this.pid = pid;
    this.habits = { ...USUAL, ...habits };
    this.s = 1 + ((this.habits.seed * 48271 + pid * 131) % 2147483646);
  }

  /** Before every tick. */
  play(w: World): void {
    if (w.time < this.at || w.over || w.players[this.pid].dead) {
      return;
    }
    const { every, hands } = this.habits;
    this.at = w.time + every * (0.6 + this.chance() * 0.8);
    let left = hands;
    const fight = this.fights(w);
    for (const [care, idea, town] of this.cares()) {
      if (left && this.chance() < (fight && town ? care * 0.3 : care)) {
        const c = idea.call(this, this.look(w));
        if (c && typeof w.exec(this.pid, c, true) !== 'string') {
          w.exec(this.pid, c);
          this.orders++;
          left--;
        } else if (c?.[0] === 'smart') {
          w.exec(this.pid, c); // a dry one always answers with a word
          this.orders++;
          left--;
        }
      }
    }
  }

  protected chance(): number {
    this.s = (this.s * 16807) % 2147483647;
    return this.s / 2147483647;
  }

  /**
   * What they think of, most urgent first, how likely each time they look, and whether it is about the town: that is
   * forgotten in a fight.
   */
  protected cares(): [care: number, idea: (v: View) => Command | null, town?: boolean][] {
    const { eye, tools } = this.habits;
    if (tools === 'only') {
      return [
        [1, this.steady],
        [eye, this.house, true],
        [eye * 0.6, this.repeatVillagers, true],
      ];
    }
    if (tools) {
      return [
        [0.9, this.defend],
        [1, this.steady],
        [eye, this.house, true],
        [eye * 1.4, this.nextAge, true],
        [eye * 0.6, this.repeatVillagers, true],
        [eye * 0.7, this.repeatSoldiers],
        [eye, this.build, true],
        [eye * 0.6, this.scout],
        [eye * 0.4, this.research, true],
        [eye, this.attack],
      ];
    }
    return [
      [0.9, this.defend],
      [eye, this.house, true],
      [eye * 1.4, this.nextAge, true],
      [eye * 0.6, this.trainVillagers, true],
      [eye * 0.3, this.employIdle, true],
      [eye, this.build, true],
      [eye * 0.4, this.site, true],
      [eye * 0.7, this.trainSoldiers],
      [eye * 0.3, this.rebalance, true],
      [eye * 0.3, this.rally, true],
      [eye * 0.6, this.scout],
      [eye * 0.4, this.research, true],
      [eye, this.attack],
    ];
  }

  /** They look at a fight: some of their people were hurt a moment ago. */
  private fights(w: World): boolean {
    return (
      w.time > 60 &&
      w.units.some(
        (u) => u.owner === this.pid && isSoldier(u) && w.tick - (u.lastHit ?? -999) < 200,
      )
    );
  }

  protected look(w: World): View {
    const mine = w.units.filter((u) => u.owner === this.pid && !u.dead);
    const villagers = mine.filter((u) => u.type === 'villager' && !u.inside);
    const by = { f: 0, w: 0, g: 0, s: 0 };
    for (const u of villagers) {
      if (u.ord?.t === 'gather') {
        by[keyOf(u.ord.res)]++;
      }
    }
    const blds = w.blds.filter((b) => b.owner === this.pid);
    const soldiers = mine.filter((u) => isSoldier(u) && !u.inside);
    return {
      w,
      p: w.players[this.pid],
      home: blds.find((b) => b.type === 'tc' && b.done),
      blds,
      villagers,
      soldiers: w.time < 300 ? soldiers.slice(1) : soldiers,
      by,
    };
  }

  // ---- villagers
  /** What they need most, first. */
  protected needs({ p, by, villagers }: View): ResourceKey[] {
    const spread = SPREAD[p.age];
    const saving = p.age < 3 && villagers.length >= AGE_AT[p.age];
    const lack = (k: ResourceKey) => {
      const stock = p.res[k] > 900 ? 0.2 : p.res[k] > 500 ? 0.6 : 1;
      const want = saving && (k === 'f' || (k === 'g' && p.age > 0)) ? 1.3 : 1;
      return spread[k] * stock * want * Math.max(6, villagers.length) - by[k];
    };
    return KEYS.filter((k) => spread[k] > 0).sort((a, b) => lack(b) - lack(a));
  }

  /** Where these villagers can get it: something they have seen that is close to home. */
  protected source(v: View, k: ResourceKey, from: Point): Entity | null {
    const { w, p, home, blds } = v;
    const land = w.nav.compAt(from.x, from.z, 0);
    const base = home ?? blds[0] ?? from;
    const known = (e: Point) => p.exp[(e.z | 0) * w.N + (e.x | 0)] === 1;
    const reach = (e: Entity) =>
      w.nav.touches({ x0: e.x - 0.5, z0: e.z - 0.5, x1: e.x + 0.5, z1: e.z + 0.5 }, 0, land);
    const at = (type: SolidResource | 'carcass' | 'fish', R: number) => {
      const drops = blds.filter(
        (b) => b.done && BUILDINGS[b.type].drop?.includes(k) && b.type !== 'dock',
      );
      const trip = (r: Point) => Math.min(...drops.map((b) => away(b, r)), away(base, r) + 4);
      return w.ress
        .filter((r) => r.type === type && known(r) && away(r, base) < R && reach(r))
        .reduce<Entity | null>((a, b) => (a && trip(a) <= trip(b) ? a : b), null);
    };
    if (k !== 'f') {
      return at(DUG[k], 36);
    }
    const eating = (type: string) =>
      v.villagers.filter((u) => u.ord?.t === 'gather' && u.ord.res === type).length;
    if (eating('berry') < 7) {
      const berries = at('berry', 18);
      if (berries) {
        return berries;
      }
    }
    const meat = at('carcass', 16);
    if (meat) {
      return meat;
    }
    const herd = w.units.find(
      (u) => u.owner === this.pid && UNITS[u.type].herd && away(u, base) < 16 && reach(u),
    );
    if (herd && eating('carcass') < 6) {
      return herd;
    }
    const farm = blds.find((b) => b.type === 'farm' && b.done && !b.wk);
    return farm ?? (eating('fish') < 6 ? at('fish', 18) : null);
  }

  protected employ(v: View, us: readonly Unit[]): Command | null {
    const [first] = us;
    if (!first) {
      return null;
    }
    for (const k of this.needs(v)) {
      const t = this.source(v, k, first);
      if (t) {
        // one farm takes one of them
        const ids = (t.k === 'b' ? [first] : us).map((u) => u.id);
        return ['smart', ids, t.x, t.z, t.id];
      }
      if (k === 'f' && v.w.can(v.p, v.w.bCost(v.p, 'farm')) && v.home) {
        const c = this.put(v, 'farm', v.home, 2, 9, [first]);
        if (c) {
          return c;
        }
      }
    }
    return null;
  }

  protected employIdle(v: View): Command | null {
    const [first, ...rest] = v.villagers.filter((u) => !u.ord);
    // a box around those who stand together
    return first ? this.employ(v, [first, ...rest.filter((u) => away(u, first) < 6)]) : null;
  }

  protected rebalance(v: View): Command | null {
    const { p, villagers, by } = v;
    const [low] = this.needs(v);
    const most = KEYS.filter((k) => k !== low).sort((a, b) => by[b] - by[a])[0];
    if (p.res[most] < 400 || p.res[low] > 150 || by[most] < 5) {
      return null;
    }
    const us = villagers.filter(
      (u) => u.ord?.t === 'gather' && u.ord.res !== 'farm' && keyOf(u.ord.res) === most,
    );
    return this.employ(v, us.slice(0, 3));
  }

  protected trainVillagers(v: View): Command | null {
    const { w, p, home, villagers } = v;
    if (!home || home.q.length > 1 || villagers.length >= this.habits.villagers || this.saves(v)) {
      return null;
    }
    const n = Math.min(5, Math.floor(p.res.f / (p.us.villager.cost.f ?? 50)));
    return n && w.time >= 0 ? ['train', [home.id], 'villager', n] : null;
  }

  protected rally(v: View): Command | null {
    const { w, home } = v;
    if (!home || w.time - this.rallied < 60) {
      return null;
    }
    for (const k of this.needs(v)) {
      const t = this.source(v, k, { x: home.x, z: home.z + 3 });
      if (t && t.k !== 'b') {
        this.rallied = w.time;
        return ['rally', [home.id], t.x, t.z, t.id];
      }
    }
    return null;
  }

  // ---- the town
  /** They have the villagers for the next age, and now only wait for its price. */
  protected saves({ w, p, villagers, home }: View): boolean {
    const id = NEXT_AGE[p.age];
    return (
      !!home &&
      !!id &&
      villagers.length >= AGE_AT[p.age] &&
      !w.techOk(p, id) &&
      !w.researching(p, id)
    );
  }

  protected nextAge(v: View): Command | null {
    const { w, p, home } = v;
    const id = NEXT_AGE[p.age];
    return home && this.saves(v) && w.can(p, w.tCost(p, id)) ? ['research', home.id, id] : null;
  }

  /** Puts a building near a place, with the closest villagers as builders. */
  protected put(
    v: View,
    type: BuildingId,
    near: Point,
    r0: number,
    r1: number,
    crew?: readonly Unit[],
  ): Command | null {
    const { w, p, villagers } = v;
    if (w.bldOk(p, type) || !w.can(p, w.bCost(p, type)) || (this.later[type] ?? 0) > w.time) {
      return null;
    }
    const q = findPlace(w, p, type, near, r0, r1, type === 'farm' ? 0 : 1);
    if (!q) {
      this.later[type] = w.time + 20;
      return null;
    }
    const n = type === 'castle' ? 5 : ['house', 'farm'].includes(type) ? 1 : 2;
    const us =
      crew ??
      villagers
        .filter((u) => !u.ord || u.ord.t === 'gather')
        .sort((a, b) => away(a, near) - away(b, near))
        .slice(0, n);
    return us.length ? ['place', type, 0, q, us.map((u) => u.id)] : null;
  }

  protected house(v: View): Command | null {
    const { w, p, home, blds } = v;
    const coming = blds.filter((b) => b.type === 'house' && !b.done).length;
    if (!home || p.cap >= (w.cfg.popCap ?? 200) || p.cap + coming * 5 - p.pop > 3 + p.age * 2) {
      return null;
    }
    return this.put(v, 'house', home, 5, 15);
  }

  protected build(v: View): Command | null {
    const { w, p, home, blds, villagers } = v;
    if (!home || blds.filter((b) => !b.done).length > 2 || (this.saves(v) && p.res.w < 300)) {
      return null;
    }
    const n = villagers.length;
    const has = (type: BuildingId) => blds.filter((b) => b.type === type).length;
    // a camp where the way home is long
    const camps: [ResourceKey, BuildingId, SolidResource, number][] = [
      ['w', 'lumber', 'tree', 7],
      ['f', 'mill', 'berry', 9],
      ['g', 'mining', 'gold', 15],
      ['s', 'mining', 'stone', 30],
    ];
    for (const [k, type, res, from] of camps) {
      const t = n >= from ? this.source(v, k, { x: home.x, z: home.z + 3 }) : null;
      if (t?.k === 'r' && t.type === res && !blds.some((b) => b.type === type && !b.done)) {
        const drops = blds.filter((b) => BUILDINGS[b.type].drop?.includes(k) && b.type !== 'dock');
        if (Math.min(...drops.map((b) => away(b, t))) > 6) {
          const c = this.put(v, type, t, 1, 5);
          if (c) {
            return c;
          }
        }
      }
    }
    const flies = w.cfg.map === 'isles';
    const plan: [BuildingId, boolean][] = [
      ['barracks', n >= 14],
      ['mill', n >= 14],
      [flies ? 'aerie' : 'range', p.age > 0],
      ['blacksmith', p.age > 0 && n > 20],
      ['stable', p.age > 0 && n > 24 && !flies],
      ['castle', p.age > 1],
      ['market', p.age > 0 && n > 28],
      ['university', p.age > 1 && n > 30],
    ];
    for (const [type, wanted] of plan) {
      if (wanted && !has(type)) {
        return this.put(v, type, home, 6, 20);
      }
    }
    return null;
  }

  /** A site that nobody works on. */
  protected site(v: View): Command | null {
    const sites = v.blds.filter(
      (b) =>
        !b.done &&
        !v.villagers.some((u) => [u.ord, ...u.q].some((o) => o && 'id' in o && o.id === b.id)),
    );
    const [b] = sites;
    const u = b && nearest(v.villagers, b);
    return u ? ['smart', [u.id], b.x, b.z, b.id] : null;
  }

  protected research(v: View): Command | null {
    const { w, p, blds, villagers } = v;
    if (villagers.length < 14 || this.saves(v)) {
      return null;
    }
    for (const b of blds) {
      const t =
        b.done && !b.q.length
          ? w.techsAt(p, b.type).find((x) => WANTED.includes(x.id) && !w.techOk(p, x.id))
          : undefined;
      if (t && w.can(p, w.tCost(p, t.id))) {
        return ['research', b.id, t.id];
      }
    }
    return null;
  }

  // ---- what the game does for them
  protected steady({ p }: View): Command | null {
    return p.plan?.focus ? null : ['steady', 'balanced'];
  }

  protected repeatVillagers({ home, villagers }: View): Command | null {
    const enough = villagers.length >= this.habits.villagers;
    return home && enough === (home.rep === 'villager')
      ? ['repeat', [home.id], 'villager', !enough]
      : null;
  }

  protected repeatSoldiers(v: View): Command | null {
    const { w, p, blds } = v;
    if (this.saves(v) && !p.plan?.save) {
      return ['save', true];
    }
    for (const b of blds) {
      if (!b.done || ['tc', 'dock', 'shrine', 'siege'].includes(b.type)) {
        continue;
      }
      const type = this.liked.find(
        (t) =>
          w.exec(this.pid, ['repeat', [b.id], t, true], true) === null &&
          (p.us[t].cost.g ?? 0) <= p.res.g + 60,
      );
      if (type && !b.rep) {
        return ['repeat', [b.id], type, true];
      }
    }
    return null;
  }

  // ---- the army
  protected readonly liked: readonly UnitId[] = [
    'tyrantRider',
    'royalGuard',
    'skylancer',
    'skyback',
    'archer',
    'skirmisher',
    'flanker',
    'spearman',
    'militia',
  ];

  protected trainSoldiers(v: View): Command | null {
    const { w, p, blds, soldiers, villagers } = v;
    if (this.saves(v) && soldiers.length > 5 + p.age * 5) {
      return null;
    }
    if (soldiers.length + villagers.length > (w.cfg.popCap ?? 200) - 4) {
      return null;
    }
    const camps = blds.filter(
      (b) => b.done && !b.q.length && !['tc', 'dock', 'shrine', 'siege'].includes(b.type),
    );
    for (const type of this.liked) {
      const ids = camps
        .filter((b) => w.exec(this.pid, ['train', [b.id], type], true) === null)
        .map((b) => b.id);
      if (ids.length) {
        return ['train', ids, type, w.can(p, times(p.us[type].cost, 5)) ? 5 : 1];
      }
    }
    return null;
  }

  /** The first rider goes round the town, further out each time. */
  protected scout(v: View): Command | null {
    const { w, home } = v;
    const u = w.units.find((e) => e.owner === this.pid && isSoldier(e) && !e.inside);
    if (!home || !u || u.ord || this.scouted > 15 || w.time > 300) {
      return null;
    }
    const n = this.scouted++;
    const r = 11 + Math.floor(n / 6) * 9;
    const a = n * 1.05;
    return ['move', [u.id], home.x + Math.sin(a) * r, home.z + Math.cos(a) * r, 'move'];
  }

  /** Enemies they can see near their buildings. */
  protected raiders({ w, p, blds }: View): Unit[] {
    return w.units.filter(
      (u) =>
        u.owner > 0 &&
        w.foe(this.pid, u.owner) &&
        !u.inside &&
        p.vis[(u.z | 0) * w.N + (u.x | 0)] &&
        blds.some((b) => away(b, u) < 13),
    );
  }

  protected defend(v: View): Command | null {
    const { w, soldiers } = v;
    if (w.time - this.defended < 8 || !soldiers.length) {
      return null;
    }
    const [foe] = this.raiders(v);
    if (!foe) {
      return null;
    }
    this.defended = w.time;
    this.attacking = false;
    return ['move', soldiers.map((u) => u.id), foe.x, foe.z, 'amove'];
  }

  protected attack(v: View): Command | null {
    const { w, soldiers, home } = v;
    const { army, peace } = this.habits;
    if (w.time - this.attacked < 25 || w.time < peace) {
      return null;
    }
    if (this.attacking && soldiers.length < army * 0.35 && home) {
      this.attacking = false;
      return ['move', soldiers.map((u) => u.id), home.x, home.z + 6, 'move'];
    }
    if (!this.attacking && soldiers.length < army) {
      return null;
    }
    const at = nearest(
      w.blds.filter(
        (b) => w.foe(this.pid, b.owner) && !BUILDINGS[b.type].wall && b.type !== 'farm',
      ),
      soldiers[0],
    );
    if (!at) {
      return null;
    }
    this.attacking = true;
    this.attacked = w.time;
    return ['move', soldiers.map((u) => u.id), at.x, at.z, 'amove'];
  }
}

const times = (c: Partial<Record<ResourceKey, number>>, n: number) =>
  Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * n]));
