// The one door for reports. Everything here is quiet: it never throws, never waits and never tells the player anything.
// Without keys, before start(), or when the player has switched it off, nothing leaves the page.
import { toError } from './clean.ts';
import type { EventName, Events } from './events.ts';
import { keyOf, Limit } from './limit.ts';
import { Counter } from './posthog.ts';
import type { Reporter, Step } from './sentry.ts';
import type { BugReport, Notes, ReportNotes, Settings } from './types.ts';

/** Steps kept to say what led to an error. */
const STEPS = 30;
/** Milliseconds after the start when the SDK is fetched, so that it is there even if the server goes away. */
const LATE = 15_000;

const NONE: Notes = { tags: {}, battle: {}, device: {} };
/** Errors from extensions and other scripts that are not the game's. */
const FOREIGN = /(chrome|moz|safari-web|safari)-extension:\/\/|^Script error\.?$/m;

const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');

export class Telemetry {
  private settings: Settings = { release: '' };
  private notes: () => Notes = () => NONE;
  private on = false;
  private counter: Counter | null = null;
  private reporter: Promise<Reporter | null> | null = null;
  private readonly limit = new Limit();
  private steps: Step[] = [];

  /** Bug reports have somewhere to go. */
  get canSend(): boolean {
    return !!this.settings.dsn;
  }

  /** There is something that the player can switch off. */
  get connected(): boolean {
    return !!(this.settings.dsn || this.settings.posthogKey);
  }

  /** Errors and statistics are sent. */
  get sharing(): boolean {
    return this.on && this.connected;
  }

  /** What the player did last, as it would go along with a report. */
  get lastSteps(): string[] {
    return this.steps.map((s) => s.message);
  }

  /** `notes` gives the facts at the moment of a report. */
  start(settings: Settings, sharing: boolean, notes: () => Notes): void {
    this.settings = settings;
    this.notes = notes;
    this.counter = settings.posthogKey ? new Counter(settings.posthogKey, settings) : null;
    this.share(sharing);
  }

  /** The player's choice. Bug reports sent by hand go out either way. */
  share(on: boolean): void {
    this.on = on;
    if (!on) {
      this.counter?.drop();
    } else if (this.settings.dsn) {
      setTimeout(() => {
        if (this.on) {
          void this.open();
        }
      }, LATE);
    }
  }

  /** Something the player did, for the list of steps before an error. */
  step(message: string): void {
    this.steps.push({ message, timestamp: Date.now() / 1000 });
    if (this.steps.length > STEPS) {
      this.steps.shift();
    }
  }

  track<E extends EventName>(event: E, properties: Events[E]): void {
    this.step(event);
    if (this.sharing) {
      this.counter?.add(event, properties);
    }
  }

  /** Sends what waits, before the page goes away. */
  flush(): void {
    this.counter?.flush();
  }

  /** Reports an error, unless the same one has just been reported. The answer is its id, or null when it is not sent. */
  report(thrown: unknown, o: ReportNotes): string | null {
    try {
      const e = toError(thrown);
      const times = this.limit.allow(keyOf(e, o.where), Date.now());
      if (!times) {
        return null;
      }
      if (!o.uncaught) {
        (o.level === 'warning' ? console.warn : console.error)(e);
      }
      if (!this.sharing || !this.settings.dsn || FOREIGN.test(`${e.message}\n${e.stack ?? ''}`)) {
        return null;
      }
      const id = newId();
      const about = { ...o, notes: this.facts(), steps: [...this.steps], times };
      void this.open().then((r) => r?.error(e, id, about));
      return id;
    } catch {
      return null;
    }
  }

  /** The facts that go along with a report made now. */
  facts(): Notes {
    try {
      return this.notes();
    } catch {
      return NONE;
    }
  }

  /** Sends a report the player wrote. True once it has arrived. */
  async send(report: BugReport): Promise<boolean> {
    try {
      const r = await this.open();
      return !!r && (await r.bug(report, [...this.steps]));
    } catch {
      return false;
    }
  }

  private open(): Promise<Reporter | null> {
    const { dsn } = this.settings;
    if (!dsn) {
      return Promise.resolve(null);
    }
    this.reporter ??= import('./sentry.ts')
      .then((m) => m.openReporter(dsn, this.settings))
      .catch(() => {
        this.reporter = null; // no connection, or not allowed here: the next report tries again
        return null;
      });
    return this.reporter;
  }
}
