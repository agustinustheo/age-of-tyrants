import type { ResourceKey } from './ids.ts';
import type { Cost } from './types.ts';

/** The resources a price names. */
export function costKeys(cost: Cost): ResourceKey[] {
  return Object.keys(cost) as ResourceKey[];
}

export function amount(cost: Cost, k: ResourceKey): number {
  return cost[k] ?? 0;
}
