<script setup lang="ts">
// The trailer. Nothing of it loads before someone wants to see it, and then all of it does: Cloudflare hands out only
// whole files, and without the whole file a browser cannot jump to another part of the film.
import { withBase } from 'vitepress';
import { nextTick, onBeforeUnmount, ref } from 'vue';

const film = ref<HTMLVideoElement>();
const state = ref<'still' | 'loading' | 'open' | 'failed'>('still');
const percent = ref(0);
const src = ref<string>();
const stop = new AbortController();

async function load(): Promise<Blob> {
  const r = await fetch(withBase('/trailer.mp4'), { signal: stop.signal });
  if (!r.ok || !r.body) {
    throw new Error(`The trailer could not be loaded: ${r.status}`);
  }
  const size = Number(r.headers.get('Content-Length'));
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = r.body.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    parts.push(next.value);
    got += next.value.length;
    percent.value = size ? Math.min(99, Math.floor((100 * got) / size)) : 0;
  }
  return new Blob(parts, { type: 'video/mp4' });
}

async function play(): Promise<void> {
  if (state.value === 'loading' || state.value === 'open') return;
  state.value = 'loading';
  try {
    const blob = await load();
    if (stop.signal.aborted) return;
    src.value = URL.createObjectURL(blob);
    state.value = 'open';
    await nextTick();
    film.value?.focus();
  } catch (e) {
    if (!stop.signal.aborted) {
      console.error(e);
      state.value = 'failed';
    }
    return;
  }
  // a browser that wants another click first shows its own button
  await film.value?.play().catch(() => undefined);
}

onBeforeUnmount(() => {
  stop.abort();
  if (src.value) {
    URL.revokeObjectURL(src.value);
  }
});
</script>

<template>
  <div class="film">
    <video
      ref="film"
      :controls="state === 'open'"
      preload="none"
      playsinline
      width="1280"
      height="720"
      :poster="withBase('/trailer.jpg')"
      :src="src"
      aria-label="The trailer of Age of Tyrants"
    ></video>
    <button v-if="state !== 'open'" type="button" :disabled="state === 'loading'" @click="play">
      <span v-if="state === 'loading'" role="status">Loading… {{ percent }}%</span>
      <span v-else-if="state === 'failed'" role="alert">It did not load. Try again</span>
      <span v-else>Play the trailer</span>
    </button>
  </div>
</template>
