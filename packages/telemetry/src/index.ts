// Error reports, bug reports and a few numbers about play. The game talks only to this package, never to a service.
// docs/telemetry.md says what is sent and when.
export type { BugReport, Facts, Notes, ReportNotes, Settings } from './types.ts';
export type { BattleFacts, EventName, Events } from './events.ts';
export { Telemetry } from './telemetry.ts';
