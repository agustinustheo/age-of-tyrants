// An upgrade of a line of units changes how they look, on the field and in the panels: all of a player's units at once,
// the ones that stand there already too. It follows from what the player knows, so the battle has nothing to remember.
import type { UnitModel } from '@tyrants/models';
import { modelAt, stageOf, upgradesOf } from '@tyrants/models';
import type { Player, TechDef, UnitId } from '@tyrants/sim';

/** What the units of this player look like now. */
export const lookOf = (p: Pick<Player, 'techs'>, type: UnitId): UnitModel =>
  modelAt(type, stageOf(type, p.techs));

/** What units look like once this is known. Nothing for a technology that upgrades no line. */
export function lookAfter(t: TechDef): UnitModel | undefined {
  const unit = t.line?.[0];
  return unit && modelAt(unit, upgradesOf(unit).indexOf(t) + 1);
}
