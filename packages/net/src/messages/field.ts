// Players with different versions of the game in one room. The name of a size stands for other maps in an older version,
// so everyone plays on the land that the host's battle names, and nobody plays on land their page does not know.
import type { BattleConfig, LandRules } from '@tyrants/sim';
import { LANDS, MAP_SIZES, MAPS } from '@tyrants/sim';
import { isRecord, whole } from './check.ts';

/** The newest land this page knows. It says so when it comes into a room. */
export const NEWEST_LAND = Math.max(...Object.keys(LANDS).map(Number));
/** The newest land of the pages that did not say so yet. */
export const OLD_LAND = 4;

/** The land of a battle that runs. A battle of the first game has no number for its rules. */
export type Field = Partial<Pick<BattleConfig, 'size' | 'land'>>;

const knows = (table: object, k: unknown): boolean =>
  k === undefined || Object.hasOwn(table, String(k));

export function readField(cfg: unknown): Field {
  if (!isRecord(cfg)) {
    return {};
  }
  const land = Object.hasOwn(LANDS, String(cfg.land)) ? (Number(cfg.land) as LandRules) : undefined;
  return { size: whole(cfg.size, 40, 400, undefined), land };
}

/** Whether a room is about a map this page does not know, because the host has a newer one. */
export const strange = (room: Record<string, unknown>): boolean =>
  !knows(MAPS, room.map) ||
  !knows(MAP_SIZES, room.size) ||
  (isRecord(room.cfg) && !knows(LANDS, room.cfg.land));
