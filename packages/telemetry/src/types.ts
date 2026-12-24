// What goes into reports. Nothing here may hold a name, chat, typed text or a room code.

/** Where reports go. Without a dsn there are no error reports, and without a posthogKey no play statistics. */
export interface Settings {
  /** The address of the Sentry project. */
  dsn?: string;
  /** The public key of the PostHog project. */
  posthogKey?: string;
  posthogHost?: string;
  /** Which build this is, like age-of-tyrants@1.2.0+abc1234. */
  release: string;
  environment?: string;
}

export type Facts = Record<string, string | number | boolean>;

/** What is true at the moment of a report. */
export interface Notes {
  /** Short facts to search by: the map, the kind of battle. */
  tags: Facts;
  /** The rest about the battle: seed, factions, time. */
  battle: Facts;
  device: Facts;
}

export interface ReportNotes {
  /** The part of the game where it happened. */
  where: string;
  /** 'warning' when the game went on without the player noticing. */
  level?: 'error' | 'warning';
  extra?: Facts;
  /** Nothing caught it: the browser has already written it to the console. */
  uncaught?: boolean;
}

/** What a player sends by hand. */
export interface BugReport {
  text: string;
  notes: Notes;
  /** A JPEG of the battlefield. */
  picture?: Uint8Array;
  /** The battle as JSON. */
  save?: string;
  /** The id of the error this is about. */
  about?: string;
}
