// Buildings: one set of layouts, eight architectural styles. Origin is the footprint centre.
import type { BuildingId } from '@tyrants/sim';
import { defence } from './defence.ts';
import { great } from './great.ts';
import type { Layout } from './kit.ts';
import { town } from './town.ts';
import { training } from './training.ts';

/** A building without a model is a type error here. */
export const BUILDING = { ...town, ...training, ...defence, ...great } satisfies Record<
  BuildingId,
  Layout
>;
