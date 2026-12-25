// Smaller copies of a sheet, for a picture seen from far away. The usual mipmaps would mix the shadow and the player's
// colour, which are both kept in the alpha of a sheet, so each pixel here is made from the four it stands for.
import * as THREE from 'three';
import type { Sheet } from './bake.ts';
import { theStudio } from './studio.ts';

/** How many times a sheet can be halved. */
export const HALVES = 2;

let shrinker: { scene: THREE.Scene; m: THREE.ShaderMaterial } | null = null;

function theShrinker() {
  if (!shrinker) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    const m = new THREE.ShaderMaterial({
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: { t: { value: null } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D t;void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2;vec4 c=vec4(0.);float b=0.,s=0.;
      for(int i=0;i<4;i++){vec4 x=texelFetch(t,p+ivec2(i&1,i>>1),0);if(x.a>.45){c+=x;b+=1.;}else if(x.a>.15)s+=1.;}
      gl_FragColor=b>1.5?c/b:b+s>1.5?vec4(0.,0.,0.,.25):vec4(0.);}`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    shrinker = { scene, m };
  }
  return shrinker;
}

/** The sheet halved so many times. Made when it is first asked for. */
export function shrunk(sheet: Sheet, times: number): THREE.WebGLRenderTarget {
  const { renderer: R, qc } = theStudio();
  while (sheet.small.length < times) {
    const from = sheet.small.at(-1) ?? sheet.rt;
    const to = new THREE.WebGLRenderTarget(Math.ceil(from.width / 2), Math.ceil(from.height / 2), {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: false,
      generateMipmaps: false,
    });
    const { scene, m } = theShrinker();
    const was = R.getRenderTarget();
    m.uniforms.t.value = from.texture;
    R.setRenderTarget(to);
    R.render(scene, qc);
    R.setRenderTarget(was);
    sheet.small.push(to);
  }
  return times ? sheet.small[times - 1] : sheet.rt;
}
