import { TRAINS } from './buildings.ts';
import { FACTIONS } from './factions.ts';
import type { BuildingId, FactionId, UnitId } from './ids.ts';
import type { BuildingDef, BuildingSelector, UnitDef, UnitSelector } from './types.ts';

/** Does an effect aimed at `sel` reach this unit? */
export function matchesUnit(def: UnitDef, sel: UnitSelector): boolean {
  if (
    sel === '*' ||
    sel === def.id ||
    sel === def.cat ||
    (def.tags as readonly string[]).includes(sel)
  ) {
    return true;
  }
  switch (sel) {
    case 'archerUnit':
      return def.id === 'archer';
    case 'shooter':
      return def.proj === 'arrow' || def.proj === 'javelin';
    case 'ranged':
      return !!def.proj;
    case 'bomber':
      return !!def.bomber;
    default:
      return false;
  }
}

/** Does an effect aimed at `sel` reach this building? */
export function matchesBuilding(def: BuildingDef, sel: BuildingSelector): boolean {
  return sel === '*' || sel === def.id || (sel === 'arrows' && !!def.arrows);
}

export function unlockedUnits(faction: FactionId, bld: BuildingId): UnitId[] {
  return (TRAINS[bld] ?? []).map((u) => (u === '@unique' ? FACTIONS[faction].unique : u));
}
