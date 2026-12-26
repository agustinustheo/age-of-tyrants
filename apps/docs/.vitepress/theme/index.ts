import '@fontsource/grenze-gotisch/700.css';
import '@fontsource/grenze/400.css';
import '@fontsource/grenze/400-italic.css';
import '@fontsource/grenze/600.css';
import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme-without-fonts';
import Cards from './Cards.vue';
import Film from './Film.vue';
import Frame from './Frame.vue';
import ModelViewer from './ModelViewer.vue';
import PlayButtons from './PlayButtons.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  Layout: Frame,
  enhanceApp({ app }) {
    app.component('Cards', Cards);
    app.component('Film', Film);
    app.component('ModelViewer', ModelViewer);
    app.component('PlayButtons', PlayButtons);
  },
} satisfies Theme;
