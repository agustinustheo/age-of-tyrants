// Starts the reports with the settings of this build, and listens for errors that nothing else catches.
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { readSharing } from '../page/storage.ts';
import { battleLeft } from './battle.ts';
import { notesOf, screenSize, touch } from './notes.ts';
import { telemetry } from './telemetry.ts';

/** `game` gives the running game, once there is one. */
export function startTelemetry(game: () => Game | undefined): void {
  // while developing nothing is sent, even when the keys are there
  const env: Partial<ImportMetaEnv> = import.meta.env.PROD ? import.meta.env : {};
  telemetry.start(
    {
      dsn: env.VITE_SENTRY_DSN,
      posthogKey: env.VITE_POSTHOG_KEY,
      posthogHost: env.VITE_POSTHOG_HOST,
      environment: env.VITE_ENVIRONMENT || 'production',
      release: __RELEASE__,
    },
    readSharing(),
    () => notesOf(game()),
  );
  addEventListener('error', (e) => {
    // an event without an error is a picture or a script that did not load, or a warning of the browser
    if (e.error) {
      telemetry.report(e.error, { where: 'the page', uncaught: true });
    }
  });
  addEventListener('unhandledrejection', (e) => {
    telemetry.report(e.reason, { where: 'a promise', uncaught: true });
  });
  $('#gl').addEventListener('webglcontextlost', () => {
    telemetry.report(new Error('The browser took the graphics away'), {
      where: '3D graphics',
      level: 'warning',
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      telemetry.flush();
    }
  });
  addEventListener('pagehide', () => {
    battleLeft();
    telemetry.flush();
  });
}

export function titleIsUp(): void {
  telemetry.track('game_loaded', {
    seconds: Math.round(performance.now() / 100) / 10,
    touch: touch(),
    screen: screenSize(),
  });
}

/** A worker does not run. The game does its work on the page instead. */
export function workerFailed(e: unknown): void {
  telemetry.report(e, { where: 'a worker', level: 'warning' });
}
