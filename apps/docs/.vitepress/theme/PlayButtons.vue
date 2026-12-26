<script setup lang="ts">
import { withBase } from 'vitepress';
</script>

<template>
  <p class="ways">
    <a class="btn go" href="../" target="_self">Play</a>
    <a class="btn" :href="withBase('/start')">Your first battle</a>
  </p>
</template>
