// Error reports of the server. Nothing is sent without a dsn.
import { createStackParser, createTransport, Scope } from '@sentry/core';
import { nodeStackLineParser, ServerRuntimeClient } from '@sentry/core/server';
import { toError } from './clean.ts';
import { keyOf, Limit } from './limit.ts';
import { NOTHING, scrub } from './scrub.ts';

/** Milliseconds to get the last report out before the server stops. */
const LAST = 2000;

export interface ServerReports {
  report(thrown: unknown, where: string): void;
  /** Waits until everything is sent, but not for long. */
  flush(): Promise<void>;
}

export function openServerReports(o: {
  dsn: string;
  release: string;
  environment?: string;
}): ServerReports {
  const client = new ServerRuntimeClient({
    ...o,
    platform: 'node',
    runtime: { name: 'node', version: process.version },
    stackParser: createStackParser(nodeStackLineParser()),
    integrations: [],
    dataCollection: NOTHING,
    sendClientReports: false,
    transport: (options) =>
      createTransport(options, async ({ body }) => {
        const r = await fetch(options.url, {
          method: 'POST',
          headers: options.headers,
          body: body as NonNullable<RequestInit['body']>,
        });
        await r.arrayBuffer();
        return {
          statusCode: r.status,
          headers: {
            'x-sentry-rate-limits': r.headers.get('x-sentry-rate-limits'),
            'retry-after': r.headers.get('retry-after'),
          },
        };
      }),
  });
  client.init();
  const limit = new Limit();
  return {
    report(thrown, where) {
      const e = toError(thrown);
      const times = limit.allow(keyOf(e, where), Date.now());
      if (!times) {
        return;
      }
      const scope = new Scope();
      scope.setClient(client);
      scope.setTag('where', where);
      scope.setExtra('times', times);
      scope.addEventProcessor((event) => scrub(event));
      scope.captureException(e, { mechanism: { type: 'generic', handled: false } });
    },
    async flush() {
      await client.flush(LAST);
    },
  };
}

/** Reports what would stop the server, and then lets it stop as it would have without this. */
export function reportCrashes(r: ServerReports): void {
  const stop = (where: string) => (e: unknown) => {
    console.error(e);
    r.report(e, where);
    void r.flush().finally(() => process.exit(1));
  };
  process.on('uncaughtException', stop('server'));
  process.on('unhandledRejection', stop('server promise'));
}
