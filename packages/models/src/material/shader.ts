// The shader code that moves and paints the models.

export const VERT_HEAD = /* glsl */ `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aX; attribute vec2 aV; attribute vec2 aU; varying vec2 vU;
attribute vec4 iA; attribute vec4 iT; attribute vec2 iE;
uniform float uTime;
varying vec3 vO; varying vec3 vON; varying vec3 vW; varying float vMat; varying float vTeam; varying vec3 vTC; varying float vClip; varying float vFlash;
mat3 rX(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rY(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rZ(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
void anim(inout vec3 p, inout vec3 n, vec4 pv, float w){
  int k=int(pv.w+.5); if(k==0) return;
  float ph=iA.x, mv=iA.y, at=iA.z, t=uTime+iE.x, hit=sin(clamp(at,0.,1.)*3.1416);
  float swing=smoothstep(0.,.35,at)*(1.-smoothstep(.38,.6,at)), lev=smoothstep(0.,.25,at)*(1.-smoothstep(.75,1.,at)); vec3 q=p-pv.xyz; mat3 R=mat3(1.); vec3 tr=vec3(0.);
  if(k==1) R=rX(-sin(ph)*.62*mv*w);
  else if(k==2) R=rX(sin(ph)*.62*mv*w);
  else if(k==3) R=rX(max(0.,cos(ph))*.95*mv*w);
  else if(k==4) R=rX(max(0.,-cos(ph))*.95*mv*w);
  // armed arms stay almost still on the march. PIKE levels its spear and thrusts, HOLD chops; a WRIST keeps a staff
  // upright whatever the arm does, and JAVELIN also turns the point to the front for the throw
  else if(k==5) { R=rX((lev*1.3+sin(ph)*.035*mv)*w); tr=vec3(0.,0.,(smoothstep(.25,.45,at)*(1.-smoothstep(.5,.75,at))*.2-lev*.04)*w); }
  else if(k==6) R=rX((2.3*swing-hit*.35-sin(ph)*.07*mv)*w);
  else if(k==7) R=rX((2.3*swing-hit*.35-sin(ph)*.07*mv+lev*1.22)*w);
  else if(k==8) R=rX((-2.3*swing+hit*.35+sin(ph)*.07*mv)*w);
  else if(k==9) R=rY((sin(t*1.5-w*1.8)*.22+sin(ph)*.16*mv)*w)*rX(sin(t*1.1-w)*.06*w-hit*.12*w);
  else if(k==10) R=rX((sin(ph*2.)*.06*mv+sin(t*1.3)*.05+hit*.55)*w)*rY(sin(t*.6)*.14*w*(1.-mv*.6));
  else if(k==11) R=rX((hit*.55+(.5-.5*cos(ph))*.24*mv*(1.-hit)+(.5-.5*cos(t*1.5))*.05*(1.-mv))*w); // bites, pants with each stride, breathes at rest
  else if(k==12) R=rX((-2.3*swing+hit*.35+sin(ph)*.35*mv)*w);
  else if(k==13) R=rX((-sin(ph)*.4*mv-hit*.25)*w);
  else if(k==14) R=rZ((sin(ph)*.5+.12)*w);
  else if(k==15) R=rZ(-(sin(ph)*.5+.12)*w);
  else if(k==16) R=rZ(sin(ph-1.)*.55*w);
  else if(k==17) R=rZ(-sin(ph-1.)*.55*w);
  else if(k==18) R=rX((.27*mv+sin(ph*2.)*.04*mv+sin(t*1.4-w*2.)*.03)*w); // streams back clear of the heels
  else if(k==19) { tr=vec3(sin(t*4.5-w*4.)*.11*w,sin(t*3.7-w*3.)*.03*w-.02*w,0.); }
  else if(k==20) tr=vec3(0.,0.,-hit*.22*w);
  else if(k==21) R=rX((1.5*swing)*w);
  else if(k==22) R=rX(-hit*.25*w);
  else if(k==25) R=rY(sin(ph)*.45*mv*w)*rZ(cos(ph)*.12*mv*w);
  else if(k==27) R=rZ(t*.9*w);
  else if(k==28) tr=vec3(0.,0.,(sin(t*1.1)*.03+.03*mv)*w);
  else if(k==29) tr=vec3(0.,sin(t*1.7)*.05*w,0.);
  p=R*q+pv.xyz+tr; n=R*n;
}
void deform(inout vec3 p, inout vec3 n){
  if(aV.x>0.5 && abs(aV.x-iA.w)>.5){ p=vec3(0.,-50.,0.); return; }
  anim(p,n,aA,aX.x); anim(p,n,aB,aX.y); p.y+=abs(sin(iA.x))*aV.y*iA.y;
}`;

export const NOISE = /* glsl */ `
float h13(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
uniform sampler2D uFow; uniform float uN,uTime,uCloud,uFowOn; uniform vec3 uFog;
float clouds(vec2 w){ vec3 q=vec3(w*.045+vec2(uTime*.012,uTime*.008),uTime*.01); return mix(1.,.62+.38*smoothstep(.36,.62,n3(q)*.65+n3(q*2.3)*.35),uCloud); }
vec3 fow(vec3 c, vec2 w){ if(uFowOn<.5) return c; vec2 uv=w/uN; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return uFog; vec2 f=texture2D(uFow,uv).rg; float e=smoothstep(.15,.85,f.r),v=smoothstep(.1,.9,f.g); float g=dot(c,vec3(.3,.55,.15)); c=mix(mix(c,vec3(g)*vec3(.86,.9,1.05),.45)*.42,c,v); return mix(uFog,c,e); }
`;
