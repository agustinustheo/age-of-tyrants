// Units and buildings as each player has them: faction bonuses and technologies applied to the tables.
import { BUILDINGS } from './data/buildings.ts';
import { amount, costKeys } from './data/cost.ts';
import { FACTIONS } from './data/factions.ts';
import type { UnitId } from './data/ids.ts';
import { mapRecord } from './data/record.ts';
import { matchesBuilding, matchesUnit } from './data/select.ts';
import { TECHS } from './data/techs.ts';
import type { BonusKey, Effect, Op, UnitDef, UnitStat, UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { DOM } from './path.ts';
import type { Player } from './types.ts';
import type { World } from './world.ts';

const UnitStatsBox = function (this: Record<string, unknown>) {
  this.id = this.name = this.desc = this.cat = this.domain = '';
  this.dom = this.hp = this.atk = this.range = this.minRange = this.rate = this.speed = 0;
  this.los = this.pop = this.r = this.h = this.age = this.mAr = this.pAr = 0;
  this.ar = this.tags = this.bonus = this.cost = null;
  this.time = this.proj = this.pierce = this.aa = this.splash = this.siegeDmg = undefined;
  this.bomber = this.volley = this.stealth = this.regen = this.cap = undefined;
  this.food = this.herd = this.flee = this.hostile = this.hidden = undefined;
} as unknown as new () => UnitStats;

/** A unit straight from the table, with its own copy of what effects change. */
export function plainStats(d: UnitDef): UnitStats {
  const dom = d.domain === 'air' ? undefined : DOM[d.domain];
  return Object.assign(new UnitStatsBox(), d, {
    mAr: d.ar[0],
    pAr: d.ar[1],
    dom,
    bonus: { ...d.bonus },
    cost: { ...d.cost },
  });
}

function changed(before: number | undefined, op: Op, by: number): number {
  return op === '*' ? (before || 0) * by : (before || 0) + by;
}

function changeUnit(d: UnitStats, stat: UnitStat, op: Op, by: number): void {
  if (stat === 'cost') {
    for (const k of costKeys(d.cost)) {
      d.cost[k] = Math.round((amount(d.cost, k) * by) / 5) * 5;
    }
  } else if (stat === 'range1') {
    if (d.range) {
      d.range += by;
    }
  } else if (isBonusStat(stat)) {
    const against = stat.slice('bonus.'.length) as BonusKey;
    d.bonus[against] = changed(d.bonus[against], op, by);
  } else {
    d[stat] = changed(d[stat], op, by);
  }
}

function isBonusStat(stat: UnitStat): stat is `bonus.${BonusKey}` {
  return stat.startsWith('bonus.');
}

function applyEffects(p: Player, fx: readonly Effect[]): void {
  for (const f of fx) {
    if (f[0] === 'p') {
      p.m[f[1]] = changed(p.m[f[1]], f[2], f[3]);
    } else if (f[0] === 'u') {
      for (const d of Object.values(p.us)) {
        if (matchesUnit(d, f[1])) {
          changeUnit(d, f[2], f[3], f[4]);
        }
      }
    } else {
      for (const d of Object.values(p.bs)) {
        if (matchesBuilding(d, f[1])) {
          d[f[2]] = changed(d[f[2]], f[3], f[4]);
        }
      }
    }
  }
}

export function computeStats(world: World, p: Player): void {
  p.m = {
    gw: 1,
    gg: 1,
    gs: 1,
    gfarm: 1,
    gfish: 1,
    ghunt: 1,
    gberry: 1,
    carry: 1,
    farmFood: 0,
    fee: 0.3,
    convert: 1,
    techCost: 1,
    bldWood: 1,
    trainMil: 1,
    trainBarracks: 1,
    trainStable: 1,
    trainAerie: 1,
    ballistics: 0,
    raise: 0,
  };
  p.us = mapRecord(UNITS, plainStats);
  p.bs = mapRecord(BUILDINGS, (d) => ({ ...d, mAr: d.ar[0], pAr: d.ar[1], air: 2 }));
  p.names = {};
  applyEffects(p, FACTIONS[p.faction].fx);
  for (const t of p.techs) {
    const T = TECHS[t];
    applyEffects(p, T.fx);
    if (T.line) {
      p.names[T.line[0]] = T.line[1];
    }
  }
  for (const [k, name] of Object.entries(p.names) as [UnitId, string][]) {
    p.us[k].name = name;
  }
  for (const u of Object.values(p.us)) {
    u.hp = Math.round(u.hp);
    u.atk = Math.round(u.atk);
  }
  for (const list of [world.units, world.blds]) {
    for (const e of list) {
      if (e.owner === p.id) {
        e._s = e.k === 'u' ? p.us[e.type] : p.bs[e.type];
        const n = e._s.hp;
        if (n !== e.max) {
          if (e.k === 'u' || e.done) {
            e.hp = Math.max(1, e.hp + n - e.max);
          }
          e.max = n;
        }
      }
    }
  }
  world.bVer++;
}
