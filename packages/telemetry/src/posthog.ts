// Counts events with PostHog, through its plain web address: https://posthog.com/docs/api/capture
// Its own library is not used, because that also watches clicks and pages and keeps things in the browser.
import type { Facts, Settings } from './types.ts';

const HOST = 'https://us.i.posthog.com';
/** Milliseconds events wait for others to go along, and the most that wait. */
const WAIT = 5000;
const MOST = 40;

interface Counted {
  event: string;
  timestamp: string;
  properties: Record<string, unknown>;
}

/** A name for this visit only. It is not kept, so two visits cannot be put together. */
const visit = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');

export class Counter {
  private readonly url: string;
  private readonly key: string;
  private readonly always: Record<string, unknown>;
  private queue: Counted[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(key: string, { posthogHost, release, environment }: Settings) {
    this.key = key;
    this.url = `${(posthogHost || HOST).replace(/\/+$/, '')}/batch/`;
    this.always = {
      distinct_id: visit(),
      release,
      environment,
      $lib: 'age-of-tyrants',
      // no profile of the person, no place on the map, no address
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: '0.0.0.0',
    };
  }

  add(event: string, properties: Facts): void {
    if (this.queue.length >= MOST) {
      return;
    }
    this.queue.push({
      event,
      timestamp: new Date().toISOString(),
      properties: { ...properties, ...this.always },
    });
    this.timer ??= setTimeout(() => this.flush(), WAIT);
  }

  /** Sends what waits. It is lost when that fails: a number is not worth trying again for. */
  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const batch = this.queue;
    if (!batch.length) {
      return;
    }
    this.queue = [];
    try {
      fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: this.key, batch }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true, // so that it still goes out when the page closes
      }).catch(() => {});
    } catch {
      /* the page may not send anything */
    }
  }

  drop(): void {
    this.queue = [];
  }
}
