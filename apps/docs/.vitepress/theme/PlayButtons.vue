<script setup lang="ts">
import { withBase } from 'vitepress';
import { GAME } from '../places.ts';
</script>

<template>
  <p class="ways">
    <a class="btn go" :href="GAME">Play</a>
    <a class="btn" :href="withBase('/start')">Your first battle</a>
  </p>
</template>
