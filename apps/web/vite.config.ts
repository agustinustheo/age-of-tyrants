import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Port of the pages while developing. The server that passes on messages between players takes the next one. */
const port = Number(process.env.PORT) || 5173;

export default defineConfig({
  // relative addresses, so that the built folder works at any path of any plain file server
  base: './',
  server: {
    port,
    strictPort: true,
    proxy: { '/play': { target: `ws://localhost:${port + 1}`, ws: true } },
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // sounds and pictures stay files: they load when they are needed
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: [
        here('index.html'),
        here('models.html'),
        ...readdirSync(here('dev')).flatMap((f) => (f.endsWith('.html') ? [here(`dev/${f}`)] : [])),
      ],
    },
  },
  test: { include: ['test/**/*.test.ts'], testTimeout: 60_000 },
});
