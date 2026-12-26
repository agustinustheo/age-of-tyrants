<script setup lang="ts">
// The place of the model viewer in a page. Its code, with three.js, loads only when this is on the screen.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import './viewer/viewer.css';

const root = ref<HTMLElement>();
const state = ref<'loading' | 'open' | 'failed'>('loading');
let close: (() => void) | undefined;
let gone = false;

onMounted(async () => {
  try {
    const { openViewer } = await import('./viewer/viewer.ts');
    if (!gone && root.value) {
      close = openViewer(root.value);
      state.value = 'open';
    }
  } catch (e) {
    console.error(e);
    state.value = 'failed';
  }
});
onBeforeUnmount(() => {
  gone = true;
  close?.();
});
</script>

<template>
  <div ref="root" class="viewer">
    <div class="side">
      <div class="vp-doc"><slot /></div>
      <nav class="list" aria-label="Models"></nav>
    </div>
    <div class="stage">
      <canvas></canvas>
      <div class="name" aria-live="polite"></div>
      <p v-if="state === 'loading'" class="wait">Loading the models…</p>
      <p v-if="state === 'failed'" class="wait" role="alert">
        The models could not be shown. The viewer needs a browser with 3D graphics.
      </p>
      <form v-show="state === 'open'" @submit.prevent>
        <label
          >Faction
          <select name="faction"></select
        ></label>
        <label
          >Pose
          <select name="pose">
            <option value="idle">Standing</option>
            <option value="walk" selected>Moving</option>
            <option value="atk">Attacking</option>
          </select></label
        >
        <label><input type="checkbox" name="spin" checked /> Turn slowly</label>
        <label><input type="checkbox" name="man" checked /> Villager for scale</label>
        <span class="hint">Drag to turn, scroll or pinch to zoom</span>
      </form>
    </div>
  </div>
</template>
