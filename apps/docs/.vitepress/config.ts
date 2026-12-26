// The website with the docs. The Help button of the game leads to it.
import { defineConfig } from 'vitepress';
import { linksOutside, paintFactions } from './markdown.ts';
import { GAME, HELP, SOURCE } from './places.ts';

export default defineConfig({
  lang: 'en-GB',
  title: 'Age of Tyrants',
  description: 'How to play Age of Tyrants, a strategy game with dinosaurs in the browser.',
  // /combat, without .html: Cloudflare and `pnpm dev` find the page
  cleanUrls: true,
  outDir: './dist',
  cacheDir: './node_modules/.vitepress',
  appearance: 'dark',
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/icon-180.png' }],
    ['meta', { property: 'og:image', content: `${GAME}/share.jpg` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  transformHead: ({ title, description, assets, page }) => [
    ['link', { rel: 'canonical', href: `${HELP}/${page.replace(/(index)?\.md$/, '')}` }],
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }],
    // the letters of nearly every line, so that the text does not change its look while it loads
    ...assets
      .filter((a) => /grenze(-gotisch-latin-700|-latin-400)-normal\..*woff2$/.test(a))
      .map((href): [string, Record<string, string>] => [
        'link',
        { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href },
      ]),
  ],
  // the tables of numbers are wide, so they get the room of the list at the side
  transformPageData: ({ relativePath, frontmatter }) =>
    relativePath.startsWith('numbers/')
      ? { frontmatter: { ...frontmatter, aside: false, pageClass: 'numbers' } }
      : undefined,
  markdown: {
    image: { lazyLoad: true },
    config: (md) => {
      linksOutside(md);
      paintFactions(md);
    },
  },
  themeConfig: {
    nav: [
      { text: 'Play the game', link: GAME, target: '_self', noIcon: true },
      {
        text: 'Guide',
        link: '/start',
        activeMatch:
          '^/(start|controls|economy|combat|factions|maps|computers|friends|watch|bugs)$',
      },
      { text: 'Numbers', link: '/numbers/', activeMatch: '^/numbers/' },
      { text: 'Models', link: '/models' },
      { text: 'Trailer', link: '/trailer' },
      { text: 'Developers', link: '/dev/', activeMatch: '^/dev/' },
      { text: 'Source code', link: SOURCE, noIcon: true },
    ],
    sidebar: {
      '/': [
        {
          text: 'Play',
          items: [
            { text: 'Your first battle', link: '/start' },
            { text: 'Controls', link: '/controls' },
            { text: 'Economy', link: '/economy' },
            { text: 'Combat', link: '/combat' },
            { text: 'Factions', link: '/factions' },
            { text: 'Maps and winning', link: '/maps' },
            { text: 'Computer players', link: '/computers' },
          ],
        },
        {
          text: 'Together',
          items: [
            { text: 'Play with friends', link: '/friends' },
            { text: 'Watch a battle', link: '/watch' },
          ],
        },
        {
          text: 'More',
          items: [
            { text: 'The numbers', link: '/numbers/' },
            { text: 'Model viewer', link: '/models' },
            { text: 'Trailer', link: '/trailer' },
            { text: 'Report a bug', link: '/bugs' },
          ],
        },
      ],
      '/numbers/': [
        {
          text: 'The numbers',
          items: [
            { text: 'Overview', link: '/numbers/' },
            { text: 'Economy and ages', link: '/numbers/economy' },
            { text: 'Units and counters', link: '/numbers/units' },
            { text: 'Buildings and upgrades', link: '/numbers/upgrades' },
            { text: 'Factions', link: '/numbers/factions' },
            { text: 'Maps and computers', link: '/numbers/maps-and-computers' },
          ],
        },
      ],
      '/dev/': [
        {
          text: 'For developers',
          items: [
            { text: 'Work on the game', link: '/dev/' },
            { text: 'How it works', link: '/dev/how-it-works' },
            { text: 'Run a server', link: '/dev/hosting' },
            { text: 'Reports and statistics', link: '/dev/telemetry' },
          ],
        },
      ],
    },
    outline: { level: [2, 3] },
    search: { provider: 'local' },
  },
  vite: {
    // the port of the game is two lower
    server: { port: (Number(process.env.PORT) || 5173) + 2, strictPort: true },
    worker: { format: 'es' },
    build: { chunkSizeWarningLimit: 1200 },
  },
});
