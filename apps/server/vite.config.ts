import { defineConfig } from 'vite';

// One file that Node can run, with the shared packages inside it.
export default defineConfig({
  build: { ssr: 'src/main.ts', outDir: 'dist', target: 'node22', emptyOutDir: true },
  ssr: { noExternal: true },
});
