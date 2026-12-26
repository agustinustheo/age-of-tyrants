<script setup lang="ts">
// The ways into the docs on the home page, each with a picture. The page lists them in its front matter as `cards`.
import { useData, withBase } from 'vitepress';

interface Card {
  title: string;
  text: string;
  /** A page, like ./start */
  link: string;
  /** A file of the folder cards/. They are small, because all of them are on one page. */
  picture: string;
}

const { frontmatter } = useData<{ cards?: Card[] }>();
const files = import.meta.glob<string>('../../cards/*.jpg', { eager: true, import: 'default' });

function picture(name: string): string {
  const file = files[`../../cards/${name}`];
  if (!file) {
    throw new Error(`There is no picture cards/${name}`);
  }
  return file;
}
const address = (link: string) => withBase(link.replace(/^\./, ''));
</script>

<template>
  <ul class="cards">
    <li v-for="(c, i) in frontmatter.cards" :key="c.link">
      <a :href="address(c.link)">
        <img
          :src="picture(c.picture)"
          alt=""
          width="640"
          height="360"
          :loading="i < 3 ? 'eager' : 'lazy'"
        />
        <strong>{{ c.title }}</strong>
        <span>{{ c.text }}</span>
      </a>
    </li>
  </ul>
</template>
