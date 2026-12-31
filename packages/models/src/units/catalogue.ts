// Every unit. The order is the one the model viewer shows them in.
import type { UnitId } from '@tyrants/sim';
import { flyers } from './flyers.ts';
import { foot } from './foot.ts';
import { riders } from './riders.ts';
import type { Draw } from './scale.ts';
import { ships } from './ships.ts';
import { upgraded } from './upgraded.ts';
import { wild } from './wild.ts';

/** A unit without a model is a type error here. The villager's loads have models of their own. */
export const UNIT = {
  ...foot,
  ...riders,
  ...flyers,
  ...ships,
  ...wild,
  ...upgraded,
} satisfies Record<UnitId, Draw>;
