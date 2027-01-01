// The state of a battle: what stands on the map, who plays, and the orders they give.
import type {
  Age,
  BuildingId,
  DifficultyId,
  FactionId,
  FormationId,
  MapId,
  Missile,
  ResourceKey,
  StanceId,
  StartId,
  TechId,
  UnitId,
} from './data/ids.ts';
import type { LandRules } from './data/land.ts';
import type { Bonus, BuildingStats, Cost, Economy, UnitStats } from './data/types.ts';

export interface Point {
  x: number;
  z: number;
}
export type Spot = [x: number, z: number];
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

// ---- setting up
export interface SeatConfig {
  name: string;
  faction: FactionId;
  color: string;
  /** Seats with the same number are allies. Everyone for themselves when left out. */
  team?: number;
  /** null for a person. */
  ai: DifficultyId | null;
}

/** Everything a battle is made from. The same config and orders always give the same battle. */
export interface BattleConfig {
  map: MapId;
  /** Tiles along one side. */
  size: number;
  /** Which rules lay out the map. Without it, the first ones. landFor gives this and the size. */
  land?: LandRules;
  seed: number;
  /** Seat 0 is player 1, and so on. */
  players: SeatConfig[];
  start?: StartId;
  /** Most population a player can have, 200 when left out. */
  popCap?: number;
  /** Speed the page plays it at. The simulation does not use it. */
  speed?: number;
}

// ---- resources on the ground
export type SolidResource = 'tree' | 'berry' | 'gold' | 'stone';
export type ResourceType = SolidResource | 'fish' | 'carcass' | 'relic';
/** What a villager or boat can be sent to gather. */
export type GatherType = Exclude<ResourceType, 'relic'> | 'farm';

// ---- orders one unit carries out
export type MoveKind = 'move' | 'amove' | 'patrol';
export interface MoveOrder {
  t: MoveKind;
  x: number;
  z: number;
  dir?: number;
  /** The other end of a patrol. */
  ax?: number;
  az?: number;
  /** Speed of the group. */
  v?: number;
  /** While the group lines up: speed of this unit, ticks that it takes, and the tick on which they go on. */
  v0?: number;
  wait?: number;
  go?: number;
  /** Points to pass before the goal, the same for a whole group but for the place each unit has in it. */
  way?: Spot[];
}
export interface AttackOrder {
  t: 'attack';
  id: number;
  force?: boolean;
  /** The unit chose this itself. */
  auto?: boolean;
}
export interface GatherOrder {
  t: 'gather';
  id: number;
  res: GatherType;
  /** 'drop' on the way home with a load. */
  ph?: 'drop' | 0;
  /** The building it brings the load to. */
  site?: number;
  /** Where it last gathered. */
  lx?: number;
  lz?: number;
  /** Failures so far. */
  fl?: number;
  /** The patch of the farm it works on. */
  fx?: number;
  fz?: number;
}
export interface ConvertOrder {
  t: 'convert';
  id: number;
  /** 0 to 1. */
  p: number;
}
export interface UnloadOrder {
  t: 'unload';
  x: number;
  z: number;
}
export interface TargetOrder {
  t: 'deposit' | 'build' | 'repair' | 'garrison' | 'heal' | 'relic';
  id: number;
}
export type Order =
  MoveOrder | AttackOrder | GatherOrder | ConvertOrder | UnloadOrder | TargetOrder;

// ---- things on the map
export interface Load {
  k: ResourceKey;
  n: number;
  /** What it came from, for the picture. */
  r?: GatherType;
}

/** The place from which a unit attacks a building. */
export interface Stand {
  x: number;
  z: number;
  /** The building. */
  id: number;
  /** Behind the others, waiting for a better one. */
  far?: 1;
  /** It is there. */
  at?: 1;
}

export interface Unit {
  id: number;
  k: 'u';
  type: UnitId;
  /** Player number, 0 for nature. */
  owner: number;
  x: number;
  z: number;
  /** Where it was at the start of the tick. */
  px: number;
  pz: number;
  dir: number;
  r: number;
  hp: number;
  max: number;
  ord: Order | null;
  q: Order[];
  /** Seconds to the next swing. */
  cd: number;
  /** Seconds into a swing, -1 when still. */
  sw: number;
  stance: StanceId;
  /** Never saved. */
  path: Spot[] | null;
  /** Id of the building or boat it is in, or 0. */
  inside: number;
  stuck: number;
  /** Times it got stuck on the way. */
  sn: number;
  born: number;
  vx: number;
  vz: number;
  /** Seconds left, for the risen dead. */
  life?: number;
  busy?: boolean;
  mv?: 0 | 1;
  want?: number;
  /** Speed of the slowest in its group. */
  vcap?: number;
  tgt?: number;
  spot?: Stand;
  /** Ticks since its last step, up to 9. */
  still?: number;
  /** A target it could not reach. */
  skip?: number;
  carry?: Load | null;
  relic?: 0 | 1;
  /** The order to go back to after sheltering. */
  prev?: Order | null;
  /** Ids of those on board. */
  gar?: number[];
  /** Where a bomber flies on to after a drop. */
  pass?: (Point & { t: number }) | null;
  wander?: Point | null;
  run?: (Point & { t: number }) | null;
  foe?: number;
  /** Hidden from enemies. */
  hid?: boolean;
  lastAtk?: number;
  lastHit?: number;
  home?: Point;
  face?: number;
  hitDone?: boolean;
  aim?: number;
  /** Path following: goal, place in the path, partial path, earliest next search. */
  gx?: number;
  gz?: number;
  pi?: number;
  part?: boolean;
  rp?: number;
  /** The tick on which this villager or boat found its work by itself. Unset when the work came from the player. */
  auto?: number;
  /** The player wants it to stand somewhere: 1 until it is there, then the tick on which it may look for work. */
  stay?: number;
  dead?: boolean;
  /** Non-serialized cached refs, kept in sync by computeStats and owner changes. */
  _s?: UnitStats;
  _t?: Entity;
}

export interface UnitJob {
  k: 'u';
  id: UnitId;
  t: number;
  c: Cost;
}
export interface TechJob {
  k: 't';
  id: TechId;
  t: number;
  c: Cost;
}
export type Job = UnitJob | TechJob;

export interface Rally extends Point {
  id: number;
  res: ResourceType | 'farm' | null;
}

export interface Building {
  id: number;
  k: 'b';
  type: BuildingId;
  owner: number;
  /** Top left tile, and tiles covered. */
  tx: number;
  tz: number;
  w: number;
  d: number;
  rot: 0 | 1;
  x: number;
  z: number;
  r: number;
  max: number;
  hp: number;
  done: boolean;
  /** 0 to 1 while it is built. */
  prog: number;
  q: Job[];
  rally: Rally | null;
  gar: number[];
  cd: number;
  /** Food left on a farm. */
  food: number;
  /** The farm's villager, or 0. */
  wk: number;
  relics: number;
  born: number;
  fire: number;
  /** One bit for each person who has seen it. */
  known?: number;
  /** Waiting for houses. */
  held?: 0 | 1;
  /** Builders on the last tick and on this one. */
  nb?: number;
  nb2?: number;
  /** Tick on which it was last worked on. */
  wt?: number;
  wk2?: number;
  told?: 0 | 1;
  /** It keeps training this, and since when it waits to order the next one. */
  rep?: UnitId;
  due?: number;
  lastHit?: number;
  dead?: boolean;
  /** Non-serialized cached stats, kept in sync by computeStats. */
  _s?: BuildingStats;
}

export interface Resource {
  id: number;
  k: 'r';
  type: ResourceType;
  owner: 0;
  x: number;
  z: number;
  amt: number;
  max: number;
  r: number;
  /** Gatherers at work on it. */
  wk: number;
  wk2?: number;
  wt?: number;
  /** 0 to 1, picks the picture. */
  v: number;
  /** For a carcass: what it was and which way it lies. */
  a?: UnitId;
  dir?: number;
  dead?: boolean;
}

export type Fighter = Unit | Building;
export type Entity = Unit | Building | Resource;

export interface Damage {
  atk: number;
  bonus: Bonus;
  pierce?: 1;
  siege?: 1;
  owner: number;
  by: number;
  /** Height it was struck from. */
  h: number;
}

export interface Projectile {
  kind: Missile;
  sx: number;
  sz: number;
  x: number;
  z: number;
  t: number;
  T: number;
  id: number;
  dmg: Damage;
  splash: number;
  from: number;
  /** From a building, at a flyer, from a flyer. */
  fb: boolean;
  air: boolean;
  fa: boolean;
  n: number;
}

// ---- players
export interface Stats {
  kills: number;
  lost: number;
  razed: number;
  gathered: number;
  trained: number;
  converted: number;
}

/** A trip across the sea. */
export interface Ferry {
  ship: number;
  crew: number[];
  /** Where they land. */
  x: number;
  z: number;
  /** The ship comes to the crew, they get on board, and it sails. */
  step: 'call' | 'board' | 'sail';
  /** When this step began. */
  t: number;
}

/**
 * push: everyone, straight or from another side. big: the same after a longer wait. counter: right after an attack on
 * its own town. raid: a few riders to a far camp. feint: a few draw attention, and the others come somewhere else.
 * air and sea: flyers or ships alone.
 */
export type AttackKind = 'push' | 'big' | 'counter' | 'raid' | 'feint' | 'air' | 'sea';

/** The attack a computer player prepares or carries out. */
export interface AttackPlan {
  kind: AttackKind;
  /** Part of its target size it waits for. */
  size: number;
  /** While some of it is still to come: a feint before the others go, or the way round to another side. */
  step?: 'feint' | 'round';
  /** Where that is, or the camp a raid goes to. */
  x?: number;
  z?: number;
  /** When this part ends at the latest. */
  until?: number;
  /** Whether it wants its allies to come along, and since when it waits for one. */
  ask?: 0 | 1;
  asked?: number;
}

/** An attack that allies make together, as one of them sees it. */
export interface Pact {
  /** Who asked, and on which tick. Those with the same two belong together. */
  by: number;
  since: number;
  foe: number;
  /** When this one sets out, and when it strikes. */
  go: number;
  strike: number;
  /** Where it gathers. Unset when it comes straight. */
  x?: number;
  z?: number;
  /** It is there. */
  there?: 1;
}

/** An attack on an ally that a computer player has seen. */
export interface Watch {
  to: number;
  /** When it began, and when it was last seen. */
  t: number;
  last: number;
  /** When it made up its mind about it. */
  done?: number;
}

/** The hands of a computer player between two decisions. */
export interface HandsState {
  /** Actions it could do now. */
  left: number;
  /** Tick at which that was so. */
  t: number;
  /** The job that had to wait. */
  next?: string;
}

/** Soldiers a computer player has sent to an ally who called. */
export interface Aid extends Point {
  /** The ally. */
  to: number;
  ids: number[];
  step: 'go' | 'stay' | 'home';
  /** When they last fought there, or, on the way, when an enemy was last there. */
  seen: number;
  /** When they give up walking. */
  until: number;
}

/** What the warships of a computer player are doing, and what it knows of those of others. */
export interface Fleet extends Point {
  /** It waits at home, goes where an enemy is, clears a landing, looks for a fight, or flees. */
  step: 'rest' | 'guard' | 'escort' | 'hunt' | 'home';
  /** When this began. */
  t: number;
  /** The ship that looks at the sea. */
  scout?: number;
  /** Ships that went home to be mended, and when. */
  mend?: { id: number; t: number }[];
  /** Where it last saw warships, how many, and when. */
  seen?: Point & { n: number; t: number };
  /** The largest enemy fleet seen lately, and when. */
  foes?: Partial<Record<UnitId, number>>;
  met?: number;
}

/** What a computer player has in mind. Saved with the battle. */
export interface Mind {
  home: Point;
  wave: number;
  /** Size of army that sets out. */
  target: number;
  attack: 0 | 1;
  /** The last hit near its town. `since` is the tick at which this fight began. */
  threat: (Point & { t: number; id: number; since?: number; p?: number }) | null;
  scoutT: number;
  n: number;
  foe: number;
  /** It can walk to the enemy. */
  reach: boolean;
  /** No new try at a building before this time. */
  cd: Record<string, number>;
  scout?: number;
  start?: number;
  band?: number[];
  rest?: number;
  ferries?: Ferry[];
  hands?: HandsState;
  plan?: AttackPlan;
  /** What its last attack was. */
  last?: AttackKind;
  /** Who is attacking its town. */
  raider?: number;
  /** When its last attack set out. */
  began?: number;
  /** Gone while nobody is away to help. */
  aid?: Aid[];
  /** What it has agreed on with its allies. Gone once the attack is over. */
  pact?: Pact;
  /** When it last thought about joining a fight of an ally. */
  joined?: number;
  /** Attacks on its allies. */
  watch?: Watch[];
  /** When it called its transports for an attack across the sea. Gone once that sets out. */
  muster?: number;
  /** Set once it has a dock and a boat. */
  fleet?: Fleet;
}

/** Where someone was struck, and on which tick. */
export type Blow = Point & { t: number };

/** What villagers who work by themselves gather most of. */
export type Focus = 'balanced' | ResourceKey;
/** What a player has told their people to do by themselves. Saved with the battle. */
export interface Plan {
  /** Unset when villagers without an order wait for one. */
  focus?: Focus;
  /** Repeat training leaves the price of the next age alone. */
  save?: 1;
  /** Where their people were struck lately. */
  danger?: (Point & { t: number })[];
  /** When each hint was last given. */
  told?: Record<string, number | undefined>;
  /** No new try to find room for a farm before this tick. */
  farm?: number;
}

export type Purse = Record<ResourceKey, number>;
export type TradeKey = 'f' | 'w' | 's';

export interface Player {
  id: number;
  name: string;
  faction: FactionId;
  color: string;
  team: number;
  /** null for a person. */
  aiLevel: DifficultyId | null;
  ai: Mind | null;
  /** Set once the player has asked for anything in it. */
  plan?: Plan;
  res: Purse;
  age: Age;
  /** In the order they were researched, which is the order they apply in. */
  techs: Set<TechId>;
  pop: number;
  cap: number;
  dead: boolean;
  /** Tiles in sight now, and tiles ever seen. */
  vis: Uint8Array;
  exp: Uint8Array;
  stat: Stats;
  alarm: number;
  /** Tick of the last call to the allies. */
  called?: number;
  /** The last blow from an enemy player. Kept only for a person with an ally, who may call. */
  struck?: Blow;
  market: Record<TradeKey, number>;
  /** Units and buildings as this player has them. */
  us: Record<UnitId, UnitStats>;
  bs: Record<BuildingId, BuildingStats>;
  /** Unit lines renamed by upgrades. */
  names: Partial<Record<UnitId, string>>;
  m: Economy;
}

// ---- what happened, for the page to show and play
/**
 * `town`: the last Town Center of the others fell before they could build another. `standoff`: nobody could grow again,
 * and this side had the most left when the time was up.
 */
export type WinReason = 'wonder' | 'relics' | 'conquest' | 'town' | 'standoff';
export type HoldReason = Extract<WinReason, 'wonder' | 'relics'>;
export interface Verdict {
  team: number;
  why: WinReason;
  time: number;
}

/** What a computer ally says to a call. */
export interface CallAnswer {
  p: number;
  /** Soldiers it sends now. */
  n: number;
  /** Soldiers who were already helping. */
  had?: number;
  /** It is attacked itself, has too few soldiers, no way to get there, or all of them fight elsewhere. */
  why?: 'attacked' | 'few' | 'way' | 'away';
}

/**
 * What a player may want to know: a camp would shorten the way home, no food is left nearby, repeat training waits for
 * houses, or what they save for can be paid.
 */
export type HintKind = 'camp' | 'food' | 'houses' | 'ready';

export type GameEvent =
  | { t: 'hint'; p: number; what: HintKind; k?: ResourceKey }
  | { t: 'gone'; e: Resource }
  | { t: 'age' | 'tech'; p: number; id: TechId }
  /** `why` is only there when the last Town Center fell too early to build another. */
  | { t: 'defeat'; p: number; why?: 'town' }
  | { t: 'herd'; x: number; z: number; p: number }
  | { t: 'hold'; p: number; why: HoldReason }
  /** Nobody can grow again and the countdown starts, or somebody can and it stops. */
  | { t: 'standoff'; on: boolean }
  | { t: 'over'; team: number; why: WinReason }
  | { t: 'relic'; p: number; x: number; z: number }
  | { t: 'heal'; x: number; z: number; id: number }
  | { t: 'chant'; x: number; z: number; id: number; from: number }
  | { t: 'converted'; x: number; z: number; p: number; old: number; id: number }
  | { t: 'clash'; x: number; z: number; big: boolean; b: boolean }
  | { t: 'shot'; kind: Missile; x: number; z: number; d: number }
  | { t: 'boom'; kind: Missile; x: number; z: number; r: number }
  | { t: 'alarm'; p: number; x: number; z: number; b: boolean }
  | { t: 'call'; p: number; x: number; z: number; answers: CallAnswer[] }
  | { t: 'die'; type: UnitId; x: number; z: number; dir: number; owner: number; id: number }
  | { t: 'raise'; x: number; z: number }
  | RuinEvent
  | { t: 'work'; k: GatherType | 'build'; x: number; z: number }
  | { t: 'fallow'; p: number; x: number; z: number }
  | { t: 'built'; p: number; type: BuildingId; x: number; z: number; id: number }
  | { t: 'housed'; p: number }
  | { t: 'trained'; p: number; type: UnitId; x: number; z: number; id: number }
  | { t: 'refused'; p: number; why: string };
export interface RuinEvent {
  t: 'ruin';
  type: BuildingId;
  x: number;
  z: number;
  w: number;
  d: number;
  owner: number;
  done: boolean;
}
export type EventType = GameEvent['t'];
export type EventOf<T extends EventType> = Extract<GameEvent, { t: T }>;

// ---- orders from a player, as plain data
export type Command =
  | [
      op: 'smart',
      units: number[],
      x: number,
      z: number,
      target: number | null,
      form?: FormationId,
      queue?: boolean,
      into?: boolean,
    ]
  | [
      op: 'move',
      units: number[],
      x: number,
      z: number,
      kind: MoveKind,
      form?: FormationId,
      queue?: boolean,
    ]
  | [op: 'rally', buildings: number[], x: number, z: number, target: number | null]
  | [op: 'stop', units: number[]]
  | [op: 'stance', units: number[], stance: StanceId]
  | [op: 'train', buildings: number[], unit: UnitId, count?: number]
  | [op: 'research', building: number, tech: TechId]
  | [op: 'cancel', building: number, place: number, id: UnitId | TechId]
  | [op: 'trade', what: TradeKey, buy: boolean]
  | [op: 'destroy', ids: number[]]
  | [op: 'steady', focus: Focus | null]
  | [op: 'repeat', buildings: number[], unit: UnitId, on: boolean]
  | [op: 'save', on: boolean]
  | [op: 'bell']
  | [op: 'call']
  | [op: 'eject', from: number]
  | [
      op: 'place',
      building: BuildingId,
      turned: 0 | 1 | boolean,
      tiles: number[],
      builders: number[],
      queue?: boolean,
    ]
  | [op: 'resign'];
/** A command that came over the network: nothing about it is known yet. */
export type UntrustedCommand = readonly unknown[];
/** null when done, a sentence when refused. A dry `smart` names the order, a dry `bell` the direction. */
export type Answer = string | boolean | null;

// ---- a saved battle
export type SavedResource = [
  id: number,
  type: ResourceType,
  x: number,
  z: number,
  amt: number,
  max: number,
  a: UnitId | null | undefined,
  dir: number | null | undefined,
  v: number,
];
/** First value, then the lengths of the runs. */
export type Runs = number[];
export interface SavedPlayer {
  res: Purse;
  age: Age;
  techs: TechId[];
  stat: Stats;
  market: Record<TradeKey, number>;
  dead: boolean;
  ai: Mind | null;
  /** Missing in saves from before a computer could take over a town. */
  lv?: DifficultyId | null;
  pop?: number;
  cap?: number;
  alarm?: number;
  /** Only there after a call. */
  called?: number;
  struck?: Blow;
  plan?: Plan;
  exp: Runs | null;
}
/** Terrain is not in here: it is made again from the config. */
export interface SavedWorld {
  v: number;
  cfg: BattleConfig;
  tick: number;
  time: number;
  nid: number;
  rng?: number;
  over: Verdict | null;
  hold: Record<string, number>;
  /** Only while it runs. */
  standoff?: number;
  remap: [number, number][];
  projs: Projectile[];
  units: Omit<Unit, 'path'>[];
  blds: Building[];
  ress: SavedResource[];
  players: SavedPlayer[];
}
