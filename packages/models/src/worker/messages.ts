import type { UnitModel } from '../library.ts';
import type { Picture } from '../paint/sheet.ts';
import type { SentModel } from '../shape/geo.ts';

/** What is wanted from a worker: a unit, or the sheet that people wear. */
export type Wanted = UnitModel | '@people';
export type Made = { livery: Picture } | (SentModel & { type: UnitModel });
