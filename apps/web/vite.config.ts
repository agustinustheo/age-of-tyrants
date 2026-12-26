import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { releaseName } from '../../scripts/release.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Port of the game while developing. The server that passes on messages takes the next one, and the docs the one after. */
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

/** The game, or with `--mode stages` the pages for visual checks: those go to a folder that no website is made from. */
const pages = (mode: string) =>
  mode === 'stages'
    ? {
        outDir: 'dev/dist',
        input: readdirSync(here('dev'))
          .filter((f) => f.endsWith('.html'))
          .map((f) => here(`dev/${f}`)),
      }
    : { outDir: 'dist', input: here('index.html') };

export default defineConfig(({ mode }) => ({
  // relative addresses, so that the built folder works at any path of any plain file server
  base: './',
  server: {
    port,
    strictPort: true,
    proxy: {
      '/play': { target: `ws://localhost:${port + 1}`, ws: true },
      '/docs': { target: `http://localhost:${port + 2}`, ws: true },
    },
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
    outDir: pages(mode).outDir,
    // sounds and pictures stay files: they load when they are needed
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: { input: pages(mode).input },
  },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
}));
