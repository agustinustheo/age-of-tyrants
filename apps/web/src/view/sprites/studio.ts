// Where models are photographed for their sprites: lights, a camera, and the shader that turns the picture into pixel art.
import { depthMaterial, U as UNI, unitMaterial, VERT_HEAD } from '@tyrants/models';
import * as THREE from 'three';
import { letGo } from '../let-go.ts';
import { FWD, SHX, SHZ, SUN } from '../projection.ts';

export interface Studio {
  renderer: THREE.WebGLRenderer;
  sc: THREE.Scene;
  /** What models are drawn with, and their shadows on the ground. */
  mat: THREE.Material;
  dep: THREE.Material;
  sh: THREE.Material;
  cam: THREE.OrthographicCamera;
  /** The photograph, at twice the size. */
  big: THREE.WebGLRenderTarget;
  /** The step that makes it small. */
  qs: THREE.Scene;
  blit: THREE.ShaderMaterial;
  qc: THREE.Camera;
  /** Largest texture/renderbuffer edge this GPU accepts. */
  maxTex: number;
}

let studio: Studio | null = null;

/** Disposes the studio's GPU resources. */
export function closeStudio(renderer?: THREE.WebGLRenderer): void {
  if (!studio || (renderer && studio.renderer !== renderer)) return;
  for (const x of [studio.mat, studio.dep, studio.sh, studio.big]) x.dispose();
  letGo(studio.qs);
  studio = null;
}

/** Call this once, before any sprite is baked. */
export function openStudio(renderer: THREE.WebGLRenderer): void {
  closeStudio();
  const sc = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff0d4', 3.5);
  sun.position.copy(SUN).multiplyScalar(50);
  sc.add(sun, new THREE.HemisphereLight('#c9dcf2', '#7c6844', 1.75));
  const mat = unitMaterial({ bake: true });
  const dep = depthMaterial();
  const sh = new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    uniforms: UNI,
    vertexShader:
      VERT_HEAD +
      `void main(){vec3 p=position,n=normal;deform(p,n);vClip=iT.w-position.y;vec3 o=instanceMatrix[3].xyz;vec3 l=(instanceMatrix*vec4(p,1.)).xyz-o;float y=max(l.y,0.);l=vec3(l.x+${SHX.toFixed(4)}*y,0.,l.z+${SHZ.toFixed(4)}*y);gl_Position=projectionMatrix*viewMatrix*vec4(o+l,1.);}`,
    fragmentShader:
      'varying float vClip;void main(){if(vClip<0.)discard;gl_FragColor=vec4(0.,0.,0.,.25);}',
  });
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 400);
  cam.position.set(-FWD[0] * 200, -FWD[1] * 200, -FWD[2] * 200);
  cam.lookAt(0, 0, 0);
  const big = new THREE.WebGLRenderTarget(16, 16, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
  });
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const blit = new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: { t: { value: big.texture }, o: { value: 0 }, leaf: { value: 0 } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D t;uniform float o,leaf;float hh(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
    float body(ivec2 p){return step(.45,texelFetch(t,p,0).a);}
    void main(){vec2 fc=floor(gl_FragCoord.xy-vec2(0.,o));ivec2 p=ivec2(fc)*2;float l1=hh(floor(fc/vec2(3.,2.))),l2=hh(floor((fc+vec2(1.,0.))/2.)+7.);if(leaf>.5){vec4 z=texelFetch(t,p,0);ivec2 j=p+ivec2(vec2((l1-.5)*13.,(l2-.5)*11.)*leaf);vec4 y=texelFetch(t,j,0);if(z.a<.45&&y.a>.45&&y.g>y.r*1.04||z.a>.45&&z.g>z.r*1.04&&(y.a<.45||y.g>y.r*1.04))p=j;}vec3 c=vec3(0.);float a=0.,b=0.,s=0.;for(int i=0;i<4;i++){vec4 x=texelFetch(t,p+ivec2(i&1,i>>1),0);if(x.a>.45){c+=x.rgb;a+=x.a;b+=1.;}else if(x.a>.15)s+=1.;}
    if(b>1.5){float e=min(min(body(p+ivec2(-2,0)),body(p+ivec2(3,0))),min(body(p+ivec2(0,-2)),body(p+ivec2(0,3))));c/=b;if(leaf>.5&&c.g>c.r*1.04)c=(c*vec3(.86,.86,.9)+.02)*(.62+.42*l1+.40*l2)*(1.+.25*step(.86,hh(fc)));c=floor(c*mix(.66,1.,e)*30.+.5)/30.;gl_FragColor=vec4(c,a/b);}else if(b+s>1.5)gl_FragColor=vec4(0.,0.,0.,.25);else gl_FragColor=vec4(0.);}`,
  });
  const qs = new THREE.Scene();
  const qm = new THREE.Mesh(q, blit);
  qm.frustumCulled = false;
  qs.add(qm);
  const gl = renderer.getContext();
  const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  const maxTex = Math.min(
    renderer.capabilities.maxTextureSize,
    rb > 0 ? rb : renderer.capabilities.maxTextureSize,
  );
  studio = { renderer, sc, mat, dep, sh, cam, big, qs, blit, qc: new THREE.Camera(), maxTex };
}

export function theStudio(): Studio {
  if (!studio) {
    throw new Error('openStudio has not been called');
  }
  return studio;
}
