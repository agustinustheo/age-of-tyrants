import * as THREE from 'three';
import { NOISE, VERT_HEAD } from './shader.ts';
import { U } from './uniforms.ts';

// opts.bake: write display-ready colour plus the team mask in alpha, for sprite atlases
export type MaterialOptions = THREE.MeshStandardMaterialParameters & { bake?: boolean };

export function unitMaterial({ bake, ...opts }: MaterialOptions = {}): THREE.MeshStandardMaterial {
  if (bake) {
    opts.blending = THREE.NoBlending;
  }
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    ...opts,
  });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal=normal; vec3 dP=position; deform(dP,objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=dP; vO=position; vON=normal; vU=aU; vMat=aX.w; vTeam=aX.z; vTC=iT.rgb; vClip=iT.w-position.y; vFlash=iE.y; vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vO,vON,vW,vTC; varying float vMat,vTeam,vClip,vFlash; varying vec2 vU;\n' +
          NOISE +
          /* glsl */ `
      float gRough; float gMetal; float gGlow; float gTeam; uniform sampler2D uPpl;
      // greys on the sheet take the garment's dye, colours stay as painted, and the masked parts take the player's colour
      vec3 paint(vec3 dye){ vec4 k=texture2D(uPpl,vU); float hi=max(k.r,max(k.g,k.b)), lo=min(k.r,min(k.g,k.b)); vec3 c=k.rgb*mix(dye,vec3(1.),smoothstep(.06,.22,(hi-lo)/max(hi,.02))); gTeam=vTeam*k.a; return mix(c,vTC*(dot(k.rgb,vec3(.33))*1.2),gTeam); }
      uniform sampler2D uSkin; uniform vec4 uSkO,uSkS,uSkR;
      vec3 skin(vec3 c){ vec3 p=vec3(abs(vO.x-uSkO.x),vO.yz-uSkO.yz), q=p*uSkO.w; q.x+=3.; vec3 r=vec3(p.x,p.yz-3./uSkO.w)/uSkR.xyz, w=pow(abs(normalize(vON)),vec3(3.));
        vec4 a=texture2D(uSkin,q.zy*uSkS.zw), b=texture2D(uSkin,vec2(q.z,q.x+uSkS.y)*uSkS.zw), f=texture2D(uSkin,vec2(q.x+uSkS.x,q.y)*uSkS.zw);
        vec3 e=abs(vec3(a.a,b.a,f.a)-r)*uSkR.xyz/uSkR.z; w*=1.-smoothstep(vec3(.012),vec3(.03),e); float t=w.x+w.y+w.z; vec3 k=(a.rgb*w.x+b.rgb*w.y+f.rgb*w.z)/max(t,1e-4); return mix(c,k,smoothstep(0.,.04,t)); }
      vec3 surface(vec3 c){
        int m=int(vMat+.5); vec3 an=abs(vON); vec2 uv= an.y>max(an.x,an.z)? vO.xz : (an.x>an.z? vO.zy : vO.xy); gRough=.88; gMetal=0.; gGlow=0.; float big=n3(vO*2.3+3.), fine=n3(vO*13.);
        if(m==1){ vec2 b=uv*vec2(2.6,4.4); float r=floor(b.y); b.x+=mod(r,2.)*.5; vec2 f=fract(b); float e=min(min(f.x,1.-f.x)*1.6,min(f.y,1.-f.y)); float id=h13(vec3(floor(b.x),r,1.7)); c*=.84+.3*id; c*=mix(.6,1.,smoothstep(.02,.12,e)); }
        else if(m==2){ float s=fract(uv.x*5.5); float id=h13(vec3(floor(uv.x*5.5),3.,1.)); c*=.8+.35*id; c*=mix(.62,1.,smoothstep(0.,.1,min(s,1.-s))); c*=.9+.2*n3(vec3(uv.x*30.,uv.y*3.,1.)); }
        else if(m==3){ float a=(an.x>an.z?vO.z:vO.x); vec2 b=vec2(a*6.,vO.y*6.5+(an.x>an.z?0.:0.)); float r=floor(b.y); b.x+=mod(r,2.)*.5; vec2 f=fract(b); c*=.78+.34*h13(vec3(floor(b.x),r,5.)); c*=mix(.62,1.08,smoothstep(0.,.35,f.y)); c*=mix(.8,1.,smoothstep(0.,.12,min(f.x,1.-f.x))); }
        else if(m==4){ c*=.72+.5*n3(vec3((an.x>an.z?vO.z:vO.x)*26.,vO.y*3.5,2.)); }
        else if(m==5){ float t=n3(vO*22.); c*=.76+.44*t; c*=.86+.26*big; gRough=.72; }
        else if(m==11){ gRough=.82; return skin(c); }
        else if(m==12){ gRough=.86; return c; }
        else if(m==13){ gRough=.42; gMetal=.3; return c*1.1; }
        else if(m==6){ gRough=.34; gMetal=.55; c*=.8+.4*n3(vO*vec3(9.,5.,9.)); }
        else if(m==7){ gGlow=1.; c*=.85+.3*sin(uTime*5.+vO.x*7.+vO.y*5.); }
        else if(m==8){ c*=.8+.32*n3(vec3(vO.x*9.,vO.y*3.,vO.z*9.)); }
        else if(m==9){ c*=.62+.66*n3(vO*7.5); c*=.85+.3*big; }
        else if(m==10){ c*=.7+.55*n3(vec3(vO.x*20.,vO.y*7.,vO.z*20.)); }
        c*=.9+.2*big; c*=.94+.12*fine; return c; }`,
      )
      .replace(
        '#include <color_fragment>',
        `if(vClip<0.) discard; vec3 base=vColor.rgb; gTeam=vTeam; if(vMat>11.5) base=paint(vColor.rgb); else if(vTeam>.01){ float l=dot(vColor.rgb,vec3(.33)); base=mix(vColor.rgb,vTC*(l*1.15),vTeam);} diffuseColor.rgb=surface(base); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.25,.12),vFlash*.6);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight+=diffuseColor.rgb*gGlow*1.6; float rim=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.); outgoingLight+=diffuseColor.rgb*rim*.22;\n#include <opaque_fragment>`,
      );
    if (bake) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <dithering_fragment>',
        'vec3 k=gl_FragColor.rgb*.92; k=k*(2.51*k+.03)/(k*(2.43*k+.59)+.14); gl_FragColor=vec4(pow(clamp(k,0.,1.),vec3(1./2.2)),1.-.5*gTeam);',
      );
    }
  };
  mat.customProgramCacheKey = () => 'unit' + !!bake + JSON.stringify(opts);
  return mat;
}

export function depthMaterial(): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace(
        '#include <begin_vertex>',
        'vec3 nn=normal; vec3 transformed=position; deform(transformed,nn); vClip=iT.w-position.y;',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vClip;')
      .replace('#include <clipping_planes_fragment>', 'if(vClip<0.) discard;');
  };
  return mat;
}
