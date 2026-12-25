import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { releaseName } from '../../scripts/release.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Port of the pages while developing. The server that passes on messages between players takes the next one. */
const port = Number(process.env.PORT) || 5173;

const release = releaseName();

/** Sends the source maps to Sentry and leaves them out of the build. Only for who has a token. */
function sourceMaps(mode: string) {
  const {
    SENTRY_AUTH_TOKEN: authToken,
    SENTRY_ORG: org,
    SENTRY_PROJECT: project,
  } = loadEnv(mode, here('.'), 'SENTRY_');
  return authToken && org && project
    ? sentryVitePlugin({
        authToken,
        org,
        project,
        url: process.env.SENTRY_URL,
        release: { name: release, inject: false, setCommits: false },
        // also those of the workers, which are built on their own
        sourcemaps: { delete: true },
        telemetry: false,
        // the game is as good without them
        errorHandler: (e) => console.warn('The source maps were not sent to Sentry:', e.message),
      })
    : null;
}

/** The model viewer and the pages for visual checks. VITE_MODEL_VIEWER=off leaves them out, for a public website. */
function modelPages(mode: string): string[] {
  if (loadEnv(mode, here('.')).VITE_MODEL_VIEWER === 'off') {
    return [];
  }
  const dev = readdirSync(here('dev')).filter((f) => f.endsWith('.html'));
  return [here('models.html'), ...dev.map((f) => here(`dev/${f}`))];
}

export default defineConfig(({ mode }) => ({
  // relative addresses, so that the built folder works at any path of any plain file server
  base: './',
  server: {
    port,
    strictPort: true,
    proxy: { '/play': { target: `ws://localhost:${port + 1}`, ws: true } },
  },
  worker: { format: 'es' },
  define: {
    __RELEASE__: JSON.stringify(release),
    __SENTRY_DEBUG__: 'false',
    __SENTRY_TRACING__: 'false',
  },
  plugins: [sourceMaps(mode)],
  build: {
    target: 'es2022',
    // sounds and pictures stay files: they load when they are needed
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: [here('index.html'), ...modelPages(mode)],
    },
  },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
}));
