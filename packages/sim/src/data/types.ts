// The shapes of the balance tables.
import type {
  Age,
  Biome,
  BuildingId,
  Category,
  Domain,
  FactionId,
  Missile,
  ResourceKey,
  Tag,
  TechId,
  UnitId,
} from './ids.ts';

export type Cost = Partial<Record<ResourceKey, number>>;
/** A yes in the balance tables. */
export type Flag = 1;
/** Extra damage against a kind of unit, or against buildings and walls. */
export type BonusKey = Category | Tag | 'building' | 'wall';
export type Bonus = Partial<Record<BonusKey, number>>;
/** Melee and pierce armour. */
export type Armour = readonly [melee: number, pierce: number];

export interface Named {
  name: string;
  desc: string;
}

/** A unit as written in the tables. UnitDef fills in what is left out here. */
export interface UnitSource extends Named {
  cat: Category;
  domain?: Domain;
  hp: number;
  atk: number;
  /** Tiles. 0 is melee. */
  range?: number;
  minRange?: number;
  /** Seconds between swings. */
  rate: number;
  ar: Armour;
  /** Tiles a second. */
  speed: number;
  /** How far it sees, in tiles. */
  los: number;
  cost?: Cost;
  /** Seconds to train. */
  time?: number;
  age?: Age;
  /** Population it takes up. */
  pop?: number;
  /** Radius. */
  r: number;
  /** Height. */
  h: number;
  tags?: readonly Tag[];
  bonus: Bonus;
  proj?: Missile;
  /** Its attack counts against pierce armour. */
  pierce?: Flag;
  /** Can hit flyers. */
  aa?: Flag;
  /** Blast radius. */
  splash?: number;
  siegeDmg?: Flag;
  bomber?: Flag;
  /** Missiles in one swing. */
  volley?: number;
  stealth?: Flag;
  /** Hit points a second. */
  regen?: number;
  /** Units it can carry. */
  cap?: number;
  /** Food in its carcass. */
  food?: number;
  herd?: Flag;
  flee?: Flag;
  hostile?: Flag;
  /** Not shown in lists of units. */
  hidden?: Flag;
}

export interface UnitDef extends UnitSource {
  id: UnitId;
  domain: Domain;
  tags: readonly Tag[];
  range: number;
  minRange: number;
  pop: number;
  age: Age;
  cost: Cost;
}

/** A unit as one player has it, after factions and technologies. */
export interface UnitStats extends UnitDef {
  mAr: number;
  pAr: number;
}

export interface BuildingSource extends Named {
  /** Tiles along a side, unless w and d say otherwise. */
  size: number;
  w?: number;
  d?: number;
  hp: number;
  cost: Cost;
  /** Seconds for one villager to build. */
  time: number;
  age: Age;
  los?: number;
  ar: Armour;
  h: number;
  /** Population it supports. */
  pop?: number;
  /** Resources it takes in, as letters. */
  drop?: string;
  /** Units that fit inside. */
  garrison?: number;
  /** Shots in a salvo. */
  arrows?: number;
  atk?: number;
  range?: number;
  /** Food of a fresh farm. */
  food?: number;
  /** Units can walk over it. */
  walk?: Flag;
  /** Stands on a shoreline. */
  water?: Flag;
  wall?: Flag;
  gate?: Flag;
  /** The building it needs first. */
  req?: BuildingId;
}

export interface BuildingDef extends BuildingSource {
  id: BuildingId;
  w: number;
  d: number;
  los: number;
}

/** A building as one player has it. */
export interface BuildingStats extends BuildingDef {
  mAr: number;
  pAr: number;
  /** Extra attack against flyers. */
  air: number;
}

/** What technologies and factions change for a whole player. */
export interface Economy {
  gw: number;
  gg: number;
  gs: number;
  gfarm: number;
  gfish: number;
  ghunt: number;
  gberry: number;
  carry: number;
  farmFood: number;
  fee: number;
  convert: number;
  techCost: number;
  bldWood: number;
  trainMil: number;
  trainBarracks: number;
  trainStable: number;
  trainAerie: number;
  ballistics: number;
  raise: number;
}

export type UnitSelector =
  '*' | UnitId | Category | Tag | 'archerUnit' | 'shooter' | 'ranged' | 'bomber';
export type BuildingSelector = '*' | BuildingId | 'arrows';
type UnitNumber =
  'hp' | 'atk' | 'range' | 'rate' | 'speed' | 'los' | 'mAr' | 'pAr' | 'splash' | 'volley' | 'regen';
type BuildingNumber = 'hp' | 'atk' | 'range' | 'los' | 'mAr' | 'pAr' | 'air';
/** `range1` lengthens only what has a range. `cost` multiplies the whole price. */
export type UnitStat = UnitNumber | 'range1' | 'cost' | `bonus.${BonusKey}`;
export type BuildingStat = BuildingNumber;
export type Op = '+' | '*';
export type Effect =
  | readonly ['u', UnitSelector, UnitStat, Op, number]
  | readonly ['b', BuildingSelector, BuildingStat, Op, number]
  | readonly ['p', keyof Economy, Op, number];

export interface TechExtras {
  icon?: string;
  /** Reaching this age is what it does. */
  ageUp?: Age;
  /** The technology it needs first. */
  req?: TechId;
  /** Renames a line of units. */
  line?: readonly [unit: UnitId, name: string];
  /** Only this faction has it. */
  faction?: FactionId;
}

export interface TechDef extends Named, TechExtras {
  id: TechId;
  at: BuildingId;
  age: Age;
  cost: Cost;
  time: number;
  fx: readonly Effect[];
}

/** How much a computer player of this faction likes each kind of unit. */
export interface Taste {
  cavalry: number;
  infantry: number;
  archer: number;
  siege: number;
  air: number;
  ship?: number;
  /** What it saves for, best first: the unit, the most of its army that may be of that kind, and whether only with ships. */
  best: readonly (readonly [unit: UnitId, most: number, wet?: 1])[];
}

export interface FactionSource {
  name: string;
  color: string;
  unique: UnitId;
  style: FactionId;
  motto: string;
  perks: readonly string[];
  fx: readonly Effect[];
  tech: readonly [name: string, desc: string, fx: readonly Effect[]];
  ai: Taste;
}

export interface FactionDef extends FactionSource {
  id: FactionId;
}

export interface MapDef extends Named {
  biome: Biome;
}

export interface DifficultyDef extends Named {
  /** The most actions it does in any minute: see ai/hands.ts. */
  apm: number;
  /** Seconds before it answers an attack on its town. */
  react: number;
  /** Plans further ahead: it goes on training villagers while it saves, and turns back from a fight it will lose. */
  keen?: boolean;
  /** Multiplies what it gathers, and its training and research when above 1. */
  eco: number;
  /** Villagers it wants. */
  vills: number;
  /** Sets the size of its first attack. */
  army: number;
  /** Seconds between two decisions. */
  think: number;
  /** Extra food, wood and gold at the start. */
  start: number;
  /** No attack before this many seconds. */
  calm?: number;
  /** How much larger each attack is than the last. */
  grow?: number;
  /** An attack is one group, and later recruits stay home. */
  bands?: boolean;
  /** Largest attack. */
  most?: number;
  /** Army limit, and as many again for each age. */
  troops?: number;
}
