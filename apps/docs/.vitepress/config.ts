// The website with the docs. The Help button of the game leads to it.
import { defineConfig } from 'vitepress';
import { linksOutside, paintFactions } from './markdown.ts';
import { GAME, SOURCE } from './places.ts';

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
  transformHead: ({ title, description, assets }) => [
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
      { text: 'Docs', link: '/start', activeMatch: '^/(?!models|trailer|$).+' },
      { text: 'Models', link: '/models' },
      { text: 'Trailer', link: '/trailer' },
      { text: 'Source code', link: SOURCE, noIcon: true },
    ],
    sidebar: [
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
          { text: 'Report a bug', link: '/bugs' },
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
        text: 'See',
        items: [
          { text: 'Model viewer', link: '/models' },
          { text: 'Trailer', link: '/trailer' },
        ],
      },
      {
        text: 'Build',
        items: [
          { text: 'Work on the game', link: '/develop' },
          { text: 'How it works', link: '/how-it-works' },
          { text: 'Run a server', link: '/hosting' },
          { text: 'Reports and statistics', link: '/telemetry' },
        ],
      },
    ],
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
