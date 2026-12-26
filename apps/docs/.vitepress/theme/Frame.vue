<script setup lang="ts">
// The frame of every page: the theme of VitePress with the mark of the game and one footer.
import title from '@tyrants/assets/art/title.jpg';
import DefaultTheme from 'vitepress/theme-without-fonts';
import Foot from './Foot.vue';

const { Layout } = DefaultTheme;
/** A file of the game, which lies one folder up. */
const icon = '/icon.svg';
</script>

<template>
  <Layout>
    <template #nav-bar-title-before>
      <img class="mark" :src="icon" alt="" width="28" height="28" />
    </template>
    <template #home-hero-before>
      <img class="scene" :src="title" alt="" width="1582" height="890" fetchpriority="high" />
    </template>
    <template #doc-after><Foot /></template>
    <template #page-bottom><Foot /></template>
    <template #layout-bottom>
      <Foot v-if="$frontmatter.layout === 'home'" />
    </template>
  </Layout>
</template>
