// The website with the docs.
import { $ } from './dom.ts';

/** Where the docs are. While developing they have a port of their own, two above that of the game. */
export const docs = (): string =>
  import.meta.env.DEV
    ? `http://${location.hostname}:${Number(location.port) + 2}/`
    : $<HTMLLinkElement>('link[rel=help]').href;

/** Inside another website, like claude.ai, the docs cannot take the place of the game. They open beside it. */
export const helpButton = (): string =>
  `<a class="btn" href="${docs()}" target="${self === top ? '_self' : '_blank'}" rel="noopener">Help</a>`;
