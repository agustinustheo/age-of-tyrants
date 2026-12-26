// tsc does not read .vue files. They hold little code, and VitePress checks that they compile.
declare module '*.vue' {
  import type { Component } from 'vue';
  const component: Component;
  export default component;
}
