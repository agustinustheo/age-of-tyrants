// Sends errors and bug reports to Sentry. This file and the SDK load late: only telemetry.ts imports it, when needed.
// The client is made by hand instead of with Sentry.init, so that nothing watches the page by itself.
import {
  BrowserClient,
  captureFeedback,
  defaultStackParser,
  linkedErrorsIntegration,
  makeFetchTransport,
  Scope,
} from '@sentry/browser';
import { NOTHING, scrub } from './scrub.ts';
import type { BugReport, Notes, ReportNotes, Settings } from './types.ts';

/** Milliseconds to wait for an answer to a bug report. A battle on a slow line takes a while. */
const PATIENCE = 30_000;

export interface Step {
  message: string;
  timestamp: number;
}

export interface Reporter {
  error(
    e: Error,
    id: string,
    o: ReportNotes & { notes: Notes; steps: Step[]; times: number },
  ): void;
  /** Resolves to true once Sentry has said that it has the report. */
  bug(r: BugReport, steps: Step[]): Promise<boolean>;
}

export function openReporter(dsn: string, { release, environment }: Settings): Reporter {
  const client = new BrowserClient({
    dsn,
    release,
    environment,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration()],
    dataCollection: NOTHING,
    sendClientReports: false,
  });
  client.init();

  const scopeFor = ({ tags, battle, device }: Notes, steps: Step[]): Scope => {
    const scope = new Scope();
    scope.setClient(client);
    scope.setTags(tags);
    scope.setContext('battle', battle);
    scope.setContext('screen', device);
    // for the names of the browser and the system
    scope.addEventProcessor((event) => {
      event.request = { headers: { 'User-Agent': navigator.userAgent } };
      return scrub(event);
    });
    for (const s of steps) {
      scope.addBreadcrumb({ category: 'game', ...s });
    }
    return scope;
  };

  return {
    error(e, id, { where, level = 'error', extra, uncaught, notes, steps, times }) {
      const scope = scopeFor(notes, steps);
      scope.setLevel(level);
      scope.setTag('where', where);
      scope.setExtras({ ...extra, times });
      scope.captureException(e, {
        event_id: id,
        mechanism: { type: 'game', handled: !uncaught },
      });
    },

    bug({ text, notes, picture, save, about }, steps) {
      return new Promise((done) => {
        const attachments = [
          ...(picture
            ? [{ filename: 'battlefield.jpg', data: picture, contentType: 'image/jpeg' }]
            : []),
          ...(save
            ? [{ filename: 'battle.json', data: save, contentType: 'application/json' }]
            : []),
        ];
        const timer = setTimeout(done, PATIENCE, false);
        let id = '';
        const stop = client.on('afterSendEvent', (event, answer) => {
          if (event.event_id === id) {
            clearTimeout(timer);
            stop();
            const code = answer.statusCode ?? 0;
            done(code >= 200 && code < 300);
          }
        });
        id = captureFeedback(
          { message: text, source: 'game', associatedEventId: about },
          { attachments },
          scopeFor(notes, steps),
        );
      });
    },
  };
}
