<script setup lang="ts">
import { SOURCE } from '../places.ts';

const licence = `${SOURCE}/blob/main/LICENSE`;
const pictures = `${SOURCE}/blob/main/packages/assets/LICENSE`;
</script>

<template>
  <footer class="foot">
    <p>
      Age of Tyrants is free software under the <a :href="licence">AGPL, version 3</a>. Its pictures
      are under <a :href="pictures">CC BY-SA 4.0</a>. <a :href="SOURCE">Source code</a>
    </p>
  </footer>
</template>
