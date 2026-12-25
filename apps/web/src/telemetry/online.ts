// Counts how playing with friends goes: who gets into a room, why not, and battles that drift apart.
import type { Drift, Match } from '@tyrants/net';
import type { Events } from '@tyrants/telemetry';
import { telemetry } from './telemetry.ts';

/** Rooms whose outcome has been counted. */
const told = new WeakSet<Match>();

export function joinFailed(reason: Events['join_failed']['reason']): void {
  telemetry.track('join_failed', { reason });
}

/** The room has changed. */
export function watchRoom(m: Match): void {
  if (m.host || !m.lob || told.has(m)) {
    return;
  }
  if (m.refused) {
    told.add(m);
    joinFailed('refused');
  } else if (m.lob.seats.some((s) => s.g === m.tag)) {
    told.add(m);
    telemetry.track('room_joined', { players: m.lob.seats.length });
  }
}

const DRIFTS: Record<Drift['what'], string> = {
  found: 'A player has a different battle',
  repaired: 'The battle was repaired by the host',
  watched: 'Someone who watches has a different battle',
};

export function reportDrift({ what, turn, behind }: Drift): void {
  telemetry.report(new Error(DRIFTS[what]), {
    where: 'playing together',
    level: 'warning',
    extra: { turn, behind },
  });
}
