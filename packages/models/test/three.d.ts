// a module of three.js that its types leave out
declare module 'three/src/renderers/shaders/DFGLUTData.js' {
  import type { DataTexture } from 'three';
  export function getDFGLUT(): DataTexture;
}
