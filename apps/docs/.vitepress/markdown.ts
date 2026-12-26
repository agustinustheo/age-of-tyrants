// What the pages get that plain Markdown does not say.
import { posix } from 'node:path';
import { FACTIONS } from '@tyrants/sim';
import type { MarkdownEnv, MarkdownRenderer } from 'vitepress';
import { SOURCE } from './places.ts';

/** Where a link of a page leads that points out of this folder: a page made from ../../../docs, or the file on GitHub. */
export function outside(url: string, from: string): string {
  const [path, hash] = url.split('#');
  const file = posix.join(from, path);
  if (/^[a-z]+:|^\/|^$/i.test(path) || file.startsWith('apps/docs/')) {
    return url;
  }
  const page = /^docs\/([\w-]+\.md)$/.exec(file)?.[1];
  return `${page ? `/dev/${page}` : `${SOURCE}/blob/main/${file}`}${hash ? `#${hash}` : ''}`;
}

/** The same Markdown is read on GitHub, so its links may lead to any file of the repository. */
export function linksOutside(md: MarkdownRenderer): void {
  md.core.ruler.push('links_outside', (state) => {
    const env = state.env as MarkdownEnv;
    // dev/hosting.md and dev/telemetry.md take their text from ../../../docs, where their links start
    const from = env.includes?.length
      ? 'docs'
      : posix.dirname(posix.join('apps/docs', env.relativePath ?? ''));
    for (const link of state.tokens.flatMap((t) => t.children ?? [])) {
      const url = link.type === 'link_open' && link.attrGet('href');
      if (url) {
        link.attrSet('href', outside(url, from));
      }
    }
  });
}

/** On the page of the factions, each one's painting stands below its name. */
export function paintFactions(md: MarkdownRenderer): void {
  md.core.ruler.push('paint_factions', (state) => {
    if ((state.env as MarkdownEnv).relativePath !== 'factions.md') {
      return;
    }
    state.tokens = state.tokens.flatMap((t, i, all) => {
      const name = t.type === 'heading_close' ? all[i - 1].content : '';
      const f = Object.values(FACTIONS).find((f) => name.includes(f.name));
      if (!f) {
        return [t];
      }
      const picture = new state.Token('html_block', '', 0);
      picture.content = `<img class="painting" src="@tyrants/assets/art/${f.id}.jpg" alt="" width="1120" height="600" loading="lazy">\n`;
      return [t, picture];
    });
  });
}
