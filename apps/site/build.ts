// Puts the game and its docs into one folder, dist, the way the website has them: the game at / and the docs at /docs/.
// apps/server hands out that folder, and apps/cloudflare/wrangler.jsonc sends it to Cloudflare.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

rmSync(here('dist'), { recursive: true, force: true });
cpSync(here('../web/dist'), here('dist'), { recursive: true });
cpSync(here('../docs/dist'), here('dist/docs'), { recursive: true });

// the game leads to the docs beside it, and not to those of the website
const LINK = /(<link rel="help" href=")[^"]+"/;
const page = readFileSync(here('dist/index.html'), 'utf8');
if (!LINK.test(page)) {
  throw new Error('apps/web/index.html has lost its link to the docs');
}
writeFileSync(here('dist/index.html'), page.replace(LINK, '$1docs/"'));
