// The shaders of mac/gfx.metal for OpenGL 3.3, line by line, so a change there belongs here too. gfx.c puts one name in front, like
// `#define body_fragment`, and each makes a shader of its own part. Rows of a picture lie as Metal keeps them: `put` turns the picture round.
#define float2 vec2
#define float3 vec3
#define float4 vec4
#define int2 ivec2
#define float3x3 mat3
#define float4x4 mat4
#define saturate(x) clamp(x, 0., 1.)
#define M_1_PI_F .318309886
#define M_PI_F 3.14159265
#ifdef VERTEX
void put(float4 p) { gl_Position = float4(p.x, -p.y, 2. * p.z - p.w, p.w); }
#define PASS out
#define v uint(gl_VertexID)
#else
layout(location = 0) out float4 paper;
#define PASS in
#define pos gl_FragCoord
#endif

float3 toS(float3 c) { c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), float3(1. / 2.2)); }
float h13(float3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(float3 x) {
  float3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + float3(1, 0, 0)), f.x), mix(h13(i + float3(0, 1, 0)), h13(i + float3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + float3(0, 0, 1)), h13(i + float3(1, 0, 1)), f.x), mix(h13(i + float3(0, 1, 1)), h13(i + float3(1, 1, 1)), f.x), f.y), f.z);
}
float h2(float2 p) { return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
/// A texel, or nothing beside the picture.
float4 at(sampler2D t, int2 p) { int2 s = textureSize(t, 0); return p.x < 0 || p.y < 0 || p.x >= s.x || p.y >= s.y ? float4(0.) : texelFetch(t, p, 0); }

// ---- models

#if defined(model_vertex) || defined(cast_vertex) || defined(bake_fragment) || defined(icon_fragment)
layout(std140) uniform Studio { float4x4 P, V; float4 sun, sunColor, up, sky, ground; float time; } S;
#endif
#if defined(model_vertex) || defined(cast_vertex)
uniform samplerBuffer g, I;
uniform int count, first;
struct Posed { float4x4 m; float4 iA, iT, iE; };
Posed posed() {
  int k = (first + gl_InstanceID) * 7;
  return Posed(float4x4(texelFetch(I, k), texelFetch(I, k + 1), texelFetch(I, k + 2), texelFetch(I, k + 3)), texelFetch(I, k + 4), texelFetch(I, k + 5), texelFetch(I, k + 6));
}
float G(int i) { return texelFetch(g, i).r; }
float3x3 rX(float a) { float s = sin(a), c = cos(a); return float3x3(1., 0., 0., 0., c, s, 0., -s, c); }
float3x3 rY(float a) { float s = sin(a), c = cos(a); return float3x3(c, 0., -s, 0., 1., 0., s, 0., c); }
float3x3 rZ(float a) { float s = sin(a), c = cos(a); return float3x3(c, s, 0., -s, c, 0., 0., 0., 1.); }
void anim(inout float3 p, inout float3 n, float4 pv, float w, float4 iA, float t) {
  int k = int(pv.w + .5); if (k == 0) return;
  float ph = iA.x, mv = iA.y, at = iA.z, hit = sin(clamp(at, 0., 1.) * 3.1416);
  float swing = smoothstep(0., .35, at) * (1. - smoothstep(.38, .6, at)), lev = smoothstep(0., .25, at) * (1. - smoothstep(.75, 1., at));
  float3 q = p - pv.xyz, tr = float3(0.); float3x3 R = float3x3(1.);
  if (k == 1) R = rX(-sin(ph) * .62 * mv * w);
  else if (k == 2) R = rX(sin(ph) * .62 * mv * w);
  else if (k == 3) R = rX(max(0., cos(ph)) * .95 * mv * w);
  else if (k == 4) R = rX(max(0., -cos(ph)) * .95 * mv * w);
  else if (k == 5) { R = rX((lev * 1.3 + sin(ph) * .035 * mv) * w); tr = float3(0., 0., (smoothstep(.25, .45, at) * (1. - smoothstep(.5, .75, at)) * .2 - lev * .04) * w); }
  else if (k == 6) R = rX((2.3 * swing - hit * .35 - sin(ph) * .07 * mv) * w);
  else if (k == 7) R = rX((2.3 * swing - hit * .35 - sin(ph) * .07 * mv + lev * 1.22) * w);
  else if (k == 8) R = rX((-2.3 * swing + hit * .35 + sin(ph) * .07 * mv) * w);
  else if (k == 9) R = rY((sin(t * 1.5 - w * 1.8) * .22 + sin(ph) * .16 * mv) * w) * rX(sin(t * 1.1 - w) * .06 * w - hit * .12 * w);
  else if (k == 10) R = rX((sin(ph * 2.) * .06 * mv + sin(t * 1.3) * .05 + hit * .55) * w) * rY(sin(t * .6) * .14 * w * (1. - mv * .6));
  else if (k == 11) R = rX((hit * .55 + (.5 - .5 * cos(ph)) * .24 * mv * (1. - hit) + (.5 - .5 * cos(t * 1.5)) * .05 * (1. - mv)) * w);
  else if (k == 12) R = rX((-2.3 * swing + hit * .35 + sin(ph) * .35 * mv) * w);
  else if (k == 13) R = rX((-sin(ph) * .4 * mv - hit * .25) * w);
  else if (k == 14) R = rZ((sin(ph) * .5 + .12) * w);
  else if (k == 15) R = rZ(-(sin(ph) * .5 + .12) * w);
  else if (k == 16) R = rZ(sin(ph - 1.) * .55 * w);
  else if (k == 17) R = rZ(-sin(ph - 1.) * .55 * w);
  else if (k == 18) R = rX((.27 * mv + sin(ph * 2.) * .04 * mv + sin(t * 1.4 - w * 2.) * .03) * w);
  else if (k == 19) tr = float3(sin(t * 4.5 - w * 4.) * .11 * w, sin(t * 3.7 - w * 3.) * .03 * w - .02 * w, 0.);
  else if (k == 20) tr = float3(0., 0., -hit * .22 * w);
  else if (k == 21) R = rX((1.5 * swing) * w);
  else if (k == 22) R = rX(-hit * .25 * w);
  else if (k == 25) R = rY(sin(ph) * .45 * mv * w) * rZ(cos(ph) * .12 * mv * w);
  else if (k == 27) R = rZ(t * .9 * w);
  else if (k == 28) tr = float3(0., 0., (sin(t * 1.1) * .03 + .03 * mv) * w);
  else if (k == 29) tr = float3(0., sin(t * 1.7) * .05 * w, 0.);
  p = R * q + pv.xyz + tr; n = R * n;
}
/// The numbers of a model lie one attribute after another: place, normal, colour, two joints, weights, variant, sheet.
struct Corner { float3 p, n, c; float4 aX; float2 aU; float3 P, N; };
Corner corner(Posed i, float time) {
  Corner o; int a = int(v) * 3, b = count * 9 + int(v) * 4, d = count * 21 + int(v) * 2;
  o.p = o.P = float3(G(a), G(a + 1), G(a + 2)); a += count * 3; o.n = o.N = float3(G(a), G(a + 1), G(a + 2)); a += count * 3; o.c = float3(G(a), G(a + 1), G(a + 2));
  float4 aA = float4(G(b), G(b + 1), G(b + 2), G(b + 3)); b += count * 4; float4 aB = float4(G(b), G(b + 1), G(b + 2), G(b + 3)); b += count * 4; o.aX = float4(G(b), G(b + 1), G(b + 2), G(b + 3));
  float2 aV = float2(G(d), G(d + 1)); d += count * 2; o.aU = float2(G(d), G(d + 1));
  if (aV.x > .5 && abs(aV.x - i.iA.w) > .5) { o.p = float3(0., -50., 0.); return o; }
  float t = time + i.iE.x;
  anim(o.p, o.n, aA, o.aX.x, i.iA, t); anim(o.p, o.n, aB, o.aX.y, i.iA, t); o.p.y += abs(sin(i.iA.x)) * aV.y * i.iA.y; return o;
}
#endif
#if defined(model_vertex) || defined(bake_fragment) || defined(icon_fragment)
PASS Surface { float3 color, normal, view, vO, vON, vTC; float mat, team, clip, flash; float2 uv; }
#ifdef VERTEX
o;
#else
i;
#endif
#endif
#ifdef model_vertex
uniform float flip;
void main() {
  Posed i = posed(); Corner c = corner(i, S.time);
  float3x3 m = float3x3(i.m), V = float3x3(S.V);
  o.normal = normalize(V * (m * (c.n / float3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))));
  float4 e = S.V * (i.m * float4(c.p, 1.)), p = S.P * e; p.z = (p.z + p.w) * .5; p.y *= flip; put(p);
  o.view = -e.xyz; o.color = c.c; o.vO = c.P; o.vON = c.N; o.uv = c.aU; o.mat = c.aX.w; o.team = c.aX.z; o.vTC = i.iT.rgb; o.clip = i.iT.w - c.P.y; o.flash = i.iE.y;
}
#endif

#if defined(bake_fragment) || defined(icon_fragment)
layout(std140) uniform Skin { float4 o, s, r; } K;
uniform sampler2D hide, sheet, dfg;
struct Look { float rough, metal, glow, team; };
/// Greys on the sheet take the garment's dye, colours stay as painted, and the masked parts take the player's colour.
float3 dyed(inout Look g, float3 dye) {
  float4 k = texture(sheet, i.uv); float hi = max(k.r, max(k.g, k.b)), lo = min(k.r, min(k.g, k.b));
  float3 c = k.rgb * mix(dye, float3(1.), smoothstep(.06, .22, (hi - lo) / max(hi, .02))); g.team = i.team * k.a;
  return mix(c, i.vTC * (dot(k.rgb, float3(.33)) * 1.2), g.team);
}
float3 skin(float3 c) {
  float3 p = float3(abs(i.vO.x - K.o.x), i.vO.yz - K.o.yz), q = p * K.o.w; q.x += 3.;
  float3 r = float3(p.x, p.yz - 3. / K.o.w) / K.r.xyz, w = pow(abs(normalize(i.vON)), float3(3.));
  float4 a = texture(hide, q.zy * K.s.zw), b = texture(hide, float2(q.z, q.x + K.s.y) * K.s.zw), f = texture(hide, float2(q.x + K.s.x, q.y) * K.s.zw);
  float3 e = abs(float3(a.a, b.a, f.a) - r) * K.r.xyz / K.r.z; w *= 1. - smoothstep(float3(.012), float3(.03), e); float s = w.x + w.y + w.z;
  return mix(c, (a.rgb * w.x + b.rgb * w.y + f.rgb * w.z) / max(s, 1e-4), smoothstep(0., .04, s));
}
float3 surface(inout Look g, float3 c, float time) {
  float3 vO = i.vO; int m = int(i.mat + .5); float3 an = abs(i.vON);
  float2 uv = an.y > max(an.x, an.z) ? vO.xz : (an.x > an.z ? vO.zy : vO.xy); float big = n3(vO * 2.3 + 3.), fine = n3(vO * 13.);
  if (m == 1) { float2 b = uv * float2(2.6, 4.4); float r = floor(b.y); b.x += mod(r, 2.) * .5; float2 f = fract(b); float e = min(min(f.x, 1. - f.x) * 1.6, min(f.y, 1. - f.y)); float id = h13(float3(floor(b.x), r, 1.7)); c *= .84 + .3 * id; c *= mix(.6, 1., smoothstep(.02, .12, e)); }
  else if (m == 2) { float s = fract(uv.x * 5.5); float id = h13(float3(floor(uv.x * 5.5), 3., 1.)); c *= .8 + .35 * id; c *= mix(.62, 1., smoothstep(0., .1, min(s, 1. - s))); c *= .9 + .2 * n3(float3(uv.x * 30., uv.y * 3., 1.)); }
  else if (m == 3) { float a = (an.x > an.z ? vO.z : vO.x); float2 b = float2(a * 6., vO.y * 6.5); float r = floor(b.y); b.x += mod(r, 2.) * .5; float2 f = fract(b); c *= .78 + .34 * h13(float3(floor(b.x), r, 5.)); c *= mix(.62, 1.08, smoothstep(0., .35, f.y)); c *= mix(.8, 1., smoothstep(0., .12, min(f.x, 1. - f.x))); }
  else if (m == 4) c *= .72 + .5 * n3(float3((an.x > an.z ? vO.z : vO.x) * 26., vO.y * 3.5, 2.));
  else if (m == 5) { float t = n3(vO * 22.); c *= .76 + .44 * t; c *= .86 + .26 * big; g.rough = .72; }
  else if (m == 11) { g.rough = .82; return skin(c); }
  else if (m == 12) { g.rough = .86; return c; }
  else if (m == 13) { g.rough = .42; g.metal = .3; return c * 1.1; }
  else if (m == 6) { g.rough = .34; g.metal = .55; c *= .8 + .4 * n3(vO * float3(9., 5., 9.)); }
  else if (m == 7) { g.glow = 1.; c *= .85 + .3 * sin(time * 5. + vO.x * 7. + vO.y * 5.); }
  else if (m == 8) c *= .8 + .32 * n3(float3(vO.x * 9., vO.y * 3., vO.z * 9.));
  else if (m == 9) { c *= .62 + .66 * n3(vO * 7.5); c *= .85 + .3 * big; }
  else if (m == 10) c *= .7 + .55 * n3(float3(vO.x * 20., vO.y * 7., vO.z * 20.));
  c *= .9 + .2 * big; c *= .94 + .12 * fine; return c;
}
float3 fresnel(float3 f0, float dotVH) { float f = exp2((-5.55473 * dotVH - 6.98316) * dotVH); return f0 * (1. - f) + f; }
/// What three.js makes of a standard material under one sun and a sky.
float3 lit(inout Look g, bool ortho) {
  float3 base = i.color; g.team = i.team;
  if (i.mat > 11.5) base = dyed(g, i.color); else if (i.team > .01) base = mix(i.color, i.vTC * (dot(i.color, float3(.33)) * 1.15), i.team);
  float3 c = mix(surface(g, base, S.time), float3(1., .25, .12), i.flash * .6);
  float3 n = normalize(i.normal), V = ortho ? float3(0, 0, 1) : normalize(i.view), L = S.sun.xyz, H = normalize(L + V);
  float3 dxy = max(abs(dFdx(n)), abs(dFdy(n)));
  float rough = min(max(g.rough, .045) + max(max(dxy.x, dxy.y), dxy.z), 1.), a = rough * rough, a2 = a * a;
  float3 diffuse = c * (1. - g.metal), f0 = mix(float3(.04), c, g.metal);
  float NL = saturate(dot(n, L)), NV = saturate(dot(n, V)), NH = saturate(dot(n, H)), VH = saturate(dot(V, H));
  float2 fab = texture(dfg, float2(rough, NV)).rg; float ess = fab.x + fab.y;
  float vis = .5 / max(NL * sqrt(a2 + (1. - a2) * NV * NV) + NV * sqrt(a2 + (1. - a2) * NL * NL), 1e-6), den = NH * NH * (a2 - 1.) + 1.;
  float3 light = NL * S.sunColor.rgb, sum = light * fresnel(f0, VH) * (vis * M_1_PI_F * a2 / (den * den)) * (1. + f0 * (1. / ess - 1.));
  sum += light * diffuse * M_1_PI_F * (1. - fresnel(float3(.04), VH));
  float single = .04 * fab.x + fab.y, avg = .04 + .96 * .047619, many = single * avg / (1. - (1. - ess) * avg) * (1. - ess);
  sum += mix(S.ground.rgb, S.sky.rgb, .5 * dot(n, S.up.xyz) + .5) * diffuse * M_1_PI_F * (1. - single - many);
  return sum + c * g.glow * 1.6 + c * pow(1. - max(0., dot(normalize(i.view), n)), 3.) * .22;
}
#endif
/// Alpha of a sheet: 0 empty, .25 shadow, .5 to 1 body, less the more of the player's colour is in it.
#ifdef bake_fragment
void main() {
  Look g = Look(.88, 0., 0., 0.); float3 c = lit(g, true); if (i.clip < 0.) discard;
  paper = float4(toS(c * .92), 1. - .5 * g.team);
}
#endif
#ifdef icon_fragment
void main() {
  Look g = Look(.88, 0., 0., 0.); float3 c = lit(g, false) * (1.25 / .6);
  c = float3x3(float3(.59719, .07600, .02840), float3(.35458, .90834, .13383), float3(.04823, .01566, .83777)) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  c = saturate(float3x3(float3(1.60475, -.10208, -.00327), float3(-.53108, 1.10813, -.07276), float3(-.07367, -.00605, 1.07602)) * c);
  paper = float4(mix(pow(c, float3(.41666)) * 1.055 - .055, c * 12.92, lessThanEqual(c, float3(.0031308))), 1.);
}
#endif

#ifdef cast_vertex
out float clip;
void main() {
  Posed i = posed(); Corner c = corner(i, S.time); clip = i.iT.w - c.P.y;
  float3 at = i.m[3].xyz, l = (i.m * float4(c.p, 1.)).xyz - at; float y = max(l.y, 0.);
  float4 p = S.P * S.V * float4(at + float3(l.x + .1289 * y, 0., l.z - .6489 * y), 1.); p.y *= -1.; p.z = .5; put(p);
}
#endif
#ifdef cast_fragment
in float clip;
void main() { if (clip < 0.) discard; paper = float4(0., 0., 0., .25); }
#endif

// ---- the photograph becomes pixel art

#ifdef full_vertex
void main() { put(float4(v == 1u ? 3. : -1., v == 2u ? 3. : -1., 0., 1.)); }
#endif
float body(sampler2D t, int2 p) { return step(.45, at(t, p).a); }
#ifdef blit_fragment
uniform sampler2D t;
uniform float2 u;
void main() {
  float leaf = u.y; float2 fc = floor(pos.xy - float2(0., u.x)); int2 p = int2(fc) * 2;
  float l1 = h2(floor(fc / float2(3., 2.))), l2 = h2(floor((fc + float2(1., 0.)) / 2.) + 7.);
  if (leaf > .5) {
    float4 z = at(t, p); int2 j = p + int2(float2((l1 - .5) * 13., (l2 - .5) * 11.) * leaf); float4 y = at(t, j);
    if ((z.a < .45 && y.a > .45 && y.g > y.r * 1.04) || (z.a > .45 && z.g > z.r * 1.04 && (y.a < .45 || y.g > y.r * 1.04))) p = j;
  }
  float3 c = float3(0.); float a = 0., b = 0., s = 0.;
  for (int i = 0; i < 4; i++) { float4 x = at(t, p + int2(i & 1, i >> 1)); if (x.a > .45) { c += x.rgb; a += x.a; b += 1.; } else if (x.a > .15) s += 1.; }
  if (b > 1.5) {
    float e = min(min(body(t, p + int2(-2, 0)), body(t, p + int2(3, 0))), min(body(t, p + int2(0, -2)), body(t, p + int2(0, 3)))); c /= b;
    if (leaf > .5 && c.g > c.r * 1.04) c = (c * float3(.86, .86, .9) + .02) * (.62 + .42 * l1 + .40 * l2) * (1. + .25 * step(.86, h2(fc)));
    paper = float4(floor(c * mix(.66, 1., e) * 30. + .5) / 30., a / b); return;
  }
  paper = b + s > 1.5 ? float4(0., 0., 0., .25) : float4(0.);
}
#endif
#ifdef shrink_fragment
uniform sampler2D t;
void main() {
  int2 p = int2(pos.xy) * 2; float4 c = float4(0.); float b = 0., s = 0.;
  for (int i = 0; i < 4; i++) { float4 x = at(t, p + int2(i & 1, i >> 1)); if (x.a > .45) { c += x; b += 1.; } else if (x.a > .15) s += 1.; }
  paper = b > 1.5 ? c / b : b + s > 1.5 ? float4(0., 0., 0., .25) : float4(0.);
}
#endif
/// Every pixel of the game as a square of the display's.
#ifdef enlarge_fragment
uniform sampler2D t;
uniform float2 u;
void main() { int2 s = textureSize(t, 0); paper = float4(texelFetch(t, min(int2(pos.xy / u * float2(s)), s - 1), 0).rgb, 1.); }
#endif

// ---- the land

#if defined(ground_vertex) || defined(water_vertex) || defined(ground_fragment) || defined(water_fragment) || defined(sprite_vertex) || defined(dot_vertex) || defined(line_vertex) || defined(mark_vertex)
layout(std140) uniform Scene { float4x4 P, V; float4 fog, sun, deep, shal; float2 size; float zoom, N, time, foggy, kind; } S;
float4 seen(float3 p) { float4 c = S.P * S.V * float4(p, 1.); return float4(c.xy, .5, 1.); }
#endif
#if defined(ground_fragment) || defined(water_fragment)
uniform sampler2D fog, height;
in Land { float3 W, N, C; } i;
float3 fow(float3 c, float2 w) {
  if (S.foggy < .5) return c;
  float2 uv = w / S.N; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return S.fog.rgb;
  float2 f = textureLod(fog, uv, 0.).rg; float e = smoothstep(.15, .85, f.r), v = smoothstep(.1, .9, f.g), g = dot(c, float3(.3, .55, .15));
  c = mix(mix(c, float3(g) * float3(.86, .9, 1.05), .45) * .42, c, v); return mix(S.fog.rgb, c, e);
}
#endif
#if defined(ground_vertex) || defined(water_vertex)
out Land { float3 W, N, C; } o;
#endif
#ifdef ground_vertex
uniform samplerBuffer g;
float3 G(int i) { return float3(texelFetch(g, i).r, texelFetch(g, i + 1).r, texelFetch(g, i + 2).r); }
void main() { int k = int(v) * 9; o.W = G(k); o.N = G(k + 3); o.C = G(k + 6); put(seen(o.W)); }
#endif
#ifdef ground_fragment
void main() {
  if (i.W.y < -.2 && max(i.W.x, i.W.z) - 1.2247 * (i.W.y + .2) > S.N) discard;
  float2 q = i.W.xz, g = floor(q * 28.) / 28.; float3 c = i.C;
  float a = n3(float3(q * .9, 1.)), b = n3(float3(g * 6., 4.)), s = n3(float3(g.x * 22. - g.y * 3., g.y * 9. + g.x * 3., 7.)), p = h2(floor(q * 28.));
  if (S.kind < .5) c *= .52 + .22 * a + .30 * b + .34 * s + .16 * (p - .5) + .16 * step(.93, p);
  else if (S.kind < 1.5) { float r = sin((q.x * .8 + q.y * 2.2 + n3(float3(q * .5, 2.)) * 5.) * 4.); c *= .80 + .14 * a + .12 * b + .08 * s + .055 * r + .08 * (p - .5); }
  else { c *= .84 + .12 * b + .08 * s + .05 * (p - .5); c = mix(c, c * float3(.8, .9, 1.05), (1. - a) * .7); }
  c *= mix(1., .6, 1. - smoothstep(-.24, .02, i.W.y)); float l = max(0., dot(normalize(i.N), S.sun.xyz)) / S.sun.y; c *= .32 + .68 * pow(l, 1.7);
  c = toS(c * 1.05); c = floor(c * 36. + .5) / 36.; paper = float4(fow(c, q), 1.);
}
#endif
#ifdef water_vertex
void main() { o.W = float3(float(v & 1u) * S.N, -.2, float(v >> 1) * S.N); o.N = o.C = float3(0.); put(seen(o.W)); }
#endif
#ifdef water_fragment
void main() {
  float3 W = i.W; float2 p = floor(W.xz * 28.) / 28.; float h = texture(height, (W.xz + .5) / (S.N + 1.)).r * 1.6 - 1.2, dp = clamp((-.2 - h) / .85, 0., 1.), t = floor(S.time * 7.) / 7.;
  float a = n3(float3(p.x * 1.6 + p.y * .6 + t * .2, p.y * 3.4 - p.x * .8 + t * .3, t * .25)), b = n3(float3(p.x * 5. - t * .5, p.y * 9. + t * .4, t * .5));
  float3 c = mix(S.shal.rgb, S.deep.rgb, smoothstep(.05, .85, dp)); c *= .66 + .5 * a + .28 * b; c += float3(.42, .52, .52) * smoothstep(.76, .88, a * .55 + b * .45) * .26;
  float fo = 1. - smoothstep(0., .22, dp + (.5 - a) * .18 + sin(t * 1.1 + n3(float3(p * .6, 1.)) * 9.) * .04); fo *= step(.5, n3(float3(p * 7., t * .4)) + fo * .32); c = mix(c, float3(.86, .92, .9), fo * .8);
  if (S.kind > 1.5) { float ic = step(dp + (n3(float3(p * .9, 3.)) - .5) * .7, .32); c = mix(c, float3(.6, .74, .82) * (.8 + .3 * n3(float3(p * 4., 1.))), ic * .85); }
  c = toS(c * 1.1); c = floor(c * 36. + .5) / 36.; float al = mix(.45, .96, smoothstep(0., .55, dp)); al = max(al, fo * .85) * smoothstep(-.02, .03, -.2 - h + .015);
  al = mix(1., al, smoothstep(.15, .85, texture(fog, W.xz / S.N).r)); paper = float4(fow(c, W.xz), al);
}
#endif

// ---- sprites

#if defined(sprite_vertex) || defined(body_fragment) || defined(shadow_fragment) || defined(ghost_fragment) || defined(seen_fragment) || defined(plan_fragment) || defined(rim_fragment)
/// How many pixels of the full sheet one of this texture stands for, how large that is on the screen, and the sheet's own scale.
uniform float3 T;
PASS Picture { float2 U, F; float3 C; float A, H; }
#ifdef VERTEX
o;
#else
i;
uniform sampler2D map;
#endif
#define TL T.x
#define TM T.y
#endif
#if defined(sprite_vertex) || defined(dot_vertex) || defined(line_vertex) || defined(mark_vertex)
uniform samplerBuffer I;
uniform int from;
float I1(int i) { return texelFetch(I, from + i).r; }
float4 I4(int i) { return float4(I1(i), I1(i + 1), I1(i + 2), I1(i + 3)); }
#endif
#ifdef sprite_vertex
uniform samplerBuffer tab;
uniform sampler2D fog;
uniform int n;
void main() {
  int k = gl_InstanceID * 11; float4 iP = I4(k), iF = I4(k + 4); int f = int(iF.x + .5); float2 corner = float2(v & 1u, v >> 1);
  float4 bx = texelFetch(tab, f); float2 an = texelFetch(tab, n + f).xy; an = floor((an + bx.xy) / TL + .5) * TL - bx.xy;
  float4 c = S.P * S.V * float4(iP.xyz, 1.); float2 px = floor((c.xy * .5 + .5) * S.size + .5), off = (corner * bx.zw - an) * S.zoom / T.z;
  float s = iP.x + iP.z + iP.w + iF.w * off.x / (S.zoom * 56.) * 1.41421;
  o.U = bx.xy + corner * bx.zw; o.C = float3(I1(k + 8), I1(k + 9), I1(k + 10)); o.A = iF.y; o.H = iF.z;
  o.F = S.foggy > .5 ? textureLod(fog, iP.xz / S.N, 0.).rg : float2(1.);
  put(float4((px + off) / S.size * 2. - 1., 1. - (s + 4.) / (2. * S.N + 12.), 1.));
}
#endif
#if defined(body_fragment) || defined(shadow_fragment) || defined(ghost_fragment) || defined(seen_fragment) || defined(plan_fragment) || defined(rim_fragment)
/// Mixes the four pixels around a place. Empty, shadow and body do not mix: the most common of them wins.
float4 look(sampler2D t, float2 u) {
  float2 p = u / TL - .5, b = floor(p), f = p - b, g = clamp((f - .5) * max(1., TM) + .5, 0., 1.); float4 c = float4(0.); float wb = 0., wc = 0., ws = 0.;
  for (int i = 0; i < 4; i++) {
    int2 o = int2(i & 1, i >> 1); float4 x = at(t, int2(b) + o); float2 k = mix(1. - f, f, float2(o)), q = mix(1. - g, g, float2(o)); float w = k.x * k.y, v = q.x * q.y + 1e-4;
    if (x.a > .45) { wb += w; wc += v; c += x * v; } else if (x.a > .15) ws += w;
  }
  return wb >= .5 ? c / wc : wb + ws >= .5 ? float4(0., 0., 0., .25) : float4(0.);
}
float inner(sampler2D t, float2 u) {
  float2 e = float2(max(TL, TL / TM), 0.);
  return min(min(body(t, int2(floor((u + e.xy) / TL))), body(t, int2(floor((u - e.xy) / TL)))), min(body(t, int2(floor((u + e.yx) / TL))), body(t, int2(floor((u - e.yx) / TL)))));
}
float3 dimmed(float3 c, float2 F) {
  float e = smoothstep(.2, .8, F.r), v = smoothstep(.15, .85, F.g); return mix(mix(c, float3(dot(c, float3(.33))), .4) * .5, c, v) * e;
}
void main() {
  float4 t = look(map, i.U);
#ifdef body_fragment
  if (t.a < .45) discard; float k = clamp((1. - t.a) * 2., 0., 1.), l = dot(t.rgb, float3(.33));
  float3 c = mix(t.rgb, i.C * (.18 + l * 1.02) + max(0., l - .72) * .6, smoothstep(.15, .6, k)); paper = float4(dimmed(mix(c, float3(1., .42, .3), i.H), i.F), i.A);
#endif
#ifdef shadow_fragment
  if (t.a < .15 || t.a > .45) discard; paper = float4(.02, .03, .06, .42 * i.A * smoothstep(.2, .8, i.F.r));
#endif
#ifdef ghost_fragment
  if (t.a < .45) discard;
  paper = inner(map, i.U) < .5 ? float4(mix(i.C, float3(1.), .75), .95) : float4(mix(i.C, t.rgb, .45), .62);
#endif
#ifdef seen_fragment
  if (t.a < .45) discard; bool edge = inner(map, i.U) < .5;
  paper = float4(dimmed(edge ? mix(i.C, float3(1.), .6) : mix(i.C, t.rgb * 1.15, .75), i.F), (edge ? .85 : .5) * i.A);
#endif
#ifdef plan_fragment
  if (t.a < .45) discard; float3 k = i.H > .1 ? float3(1., .36, .26) : float3(.62, 1., .66);
  paper = inner(map, i.U) < .5 ? float4(k, .95) : float4(mix(k, t.rgb, .55), .5);
#endif
#ifdef rim_fragment
  if (t.a < .45 || inner(map, i.U) > .5) discard; paper = float4(mix(i.C, float3(1.), .8), .85);
#endif
}
#endif

// ---- dust, lines and rings

#if defined(dot_vertex) || defined(line_vertex) || defined(mark_vertex) || defined(dot_fragment) || defined(plain_fragment)
PASS Mark { float4 c; float2 u; float s; }
#ifdef VERTEX
o;
float2 square(uint k) { return float2((k & 1u) != 0u ? 1. : -1., (k >> 1) != 0u ? 1. : -1.); }
#else
i;
#endif
#endif
#ifdef dot_vertex
void main() {
  int k = gl_InstanceID * 8; float4 a = I4(k); o.c = I4(k + 4); o.u = square(v); o.s = a.x * 3. + a.z; float4 p = seen(a.xyz); p.xy += o.u * a.w * 56. * S.zoom * 2. / S.size; put(p);
}
#endif
#ifdef dot_fragment
void main() {
  float2 q = floor(i.u * 9. + .5) / 9.; float a = i.c.a > 1.5 ? step(length(i.u), 1.) : (1. - smoothstep(.2, 1., length(q) + (n3(float3(q * 2.2, i.s)) - .5) * .8)) * i.c.a;
  a = floor(a * 4. + .5) / 4.; if (a < .1) discard; paper = float4(i.c.rgb, min(1., a));
}
#endif
#ifdef line_vertex
void main() {
  int k = gl_InstanceID * 12; float4 f = I4(k), t = I4(k + 4); float2 a = seen(f.xyz).xy * S.size * .5, b = seen(t.xyz).xy * S.size * .5, d = normalize(b - a + float2(1e-4)), u = square(v);
  o.c = I4(k + 8); o.u = u; o.s = 0.; put(float4((mix(a, b, u.x * .5 + .5) + float2(-d.y, d.x) * u.y * max(.75, f.w * .5 * S.zoom)) * 2. / S.size, .5, 1.));
}
#endif
#ifdef plain_fragment
void main() { paper = i.c; }
#endif
/// A ring, the shadow of a flyer, a square, or a square that is filled too. Lines have the same width at every zoom.
#ifdef mark_vertex
uniform int kind;
void main() {
  float4 at = I4(gl_InstanceID * 8), c = I4(gl_InstanceID * 8 + 4); int w = int(v), n = kind == 0 ? 48 : kind == 1 ? 20 : 4, edge = kind == 1 ? 0 : n * 6, i = w / 6, j = w % 6; bool fill = w >= edge, inside = fill ? kind != 1 : j == 2 || j == 3 || j == 5;
  float solid = kind == 1 ? .34 : fill ? .2 : 1.; if (fill) { i = (w - edge) / 3; j = (w - edge) % 3; }
  int q = fill ? (j == 0 ? 0 : i + j) : (i + (j == 1 || j == 4 || j == 5 ? 1 : 0)) % n; float t = float(q) / float(n) * 2. * M_PI_F;
  float2 p = kind < 2 ? float2(cos(t), sin(t)) : float2(q % 3 == 0 ? -.5 : .5, q < 2 ? -.5 : .5), way = inside ? (kind < 2 ? -p : -sign(p)) : float2(0.);
  p = p * float2(at.w, c.a) + way * 2. * max(1., sqrt(S.zoom)) / (S.zoom * 56.);
  o.c = float4(c.rgb, solid); o.u = float2(0.); o.s = 0.; put(seen(at.xyz + float3(p.x, 0., p.y)));
}
#endif

// ---- the interface: pieces laid over the field, in pixels of the window

#if defined(laid_vertex) || defined(laid_fragment)
#define FILL 0
#define SHEET 1
#define STONE 2
#define IMAGE 3
#define ALONG 4
#define ROUND 5
#define SHADE 6
#define EDGE 7
#define LINE 8
#define RING 9
#define MARK 10
#define LAND 11
#define GLOOM 12
/// Where it is, what it may not leave, two colours, numbers of its own, and which kind it is with its softness, brightness and greyness.
struct Bit { float4 at, clip, a, b, own, is; };
uniform samplerBuffer B;
Bit bit(int k) { k *= 6; return Bit(texelFetch(B, k), texelFetch(B, k + 1), texelFetch(B, k + 2), texelFetch(B, k + 3), texelFetch(B, k + 4), texelFetch(B, k + 5)); }
flat PASS int piece;
#endif
#ifdef laid_vertex
uniform float2 size;
uniform int first;
void main() {
  piece = first + gl_InstanceID; Bit b = bit(piece); float2 u = float2(v & 1u, v >> 1), p = b.at.xy + b.at.zw * u; int kind = int(b.is.x);
  if (kind >= MARK) { // from tiles of the map to the small map that lies on its corner
    float2 c = b.at.xy + b.at.zw * .5; float2 q = c + (b.at.zw * .5 + (kind == MARK ? b.is.y / b.own.w : 0.)) * (u * 2. - 1.);
    p = b.own.xy + b.own.z * float2(.5 + (q.x - q.y) / (2. * b.is.y), (q.x + q.y) / (4. * b.is.y));
  }
  p = clamp(p, b.clip.xy, b.clip.zw); put(float4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.));
}
#endif
#ifdef laid_fragment
uniform sampler2D sheet, grain, image;
float4 thin(float4 c) { return float4(c.rgb * c.a, c.a); }
float bell(float x) { float s = sign(x), a = abs(x); a = 1. + (.278393 + (.230389 + .078108 * (a * a)) * a) * a; a *= a; return s - s / (a * a); }
float4 laid(Bit b) {
  float2 p = pos.xy; float4 c = thin(b.a); float2 from = p - b.at.xy, to = b.at.xy + b.at.zw - p; int kind = int(b.is.x);
  if (kind == FILL) { if (b.is.y > 0.) { float2 q = abs(from - b.at.zw * .5) - b.at.zw * .5 + b.is.y; c *= clamp(b.is.y + .5 - length(max(q, 0.)) - min(max(q.x, q.y), 0.), 0., 1.); } }
  else if (kind == SHEET) c = texelFetch(sheet, int2(from + b.own.xy), 0) * c.a * float4(b.a.rgb, 1.);
  else if (kind == STONE) { float3 g = texture(grain, (p - b.own.xy) / b.own.z).rgb, d = b.a.rgb; c = thin(float4(mix(1. - 2. * (1. - d) * (1. - g), 2. * d * g, step(d, float3(.5))), b.a.a)); }
  else if (kind == IMAGE) { float2 u = (p - b.own.xy) / b.own.zw, s = float2(textureSize(image, 0)) / b.own.zw; float l = floor(max(0., log2(min(s.x, s.y)) + .001)); c = textureLod(image, u, l) * b.a.a; if (b.is.y > 0.) c *= clamp(from.x / b.at.z / .3, 0., 1.); }
  else if (kind == ALONG) c = mix(thin(b.a), thin(b.b), clamp(((b.own.z > 0. ? p.x : p.y) - b.own.x) / (b.own.y - b.own.x), 0., 1.));
  else if (kind == ROUND) c = mix(thin(b.a), thin(b.b), clamp(length(p - b.own.xy) / b.own.z, 0., 1.));
  else if (kind == SHADE) {
    float2 lo = (p - b.own.xy) / (b.is.y * 1.41421356), hi = (p - b.own.xy - b.own.zw) / (b.is.y * 1.41421356);
    if (all(greaterThan(p, b.b.xy)) && all(lessThan(p, b.b.zw))) discard; c *= (bell(lo.x) - bell(hi.x)) * (bell(lo.y) - bell(hi.y)) * .25;
  } else if (kind == EDGE) { // top and left in one colour, right and bottom in the other, joined on the slant
    float4 w = b.own; float4 d = float4(from.y, to.x, to.y, from.x); bvec4 on = lessThan(d, w); if (!any(on)) discard; bool one = on.x || on.w, two = on.y || on.z; float k = one ? 1. : 0.;
    if (one && two) { float2 s = on.x && on.y ? float2(d.x / w.x, d.y / w.y) : on.z && on.w ? float2(d.w / w.w, d.z / w.z) : float2(0., 1.); float m = on.x && on.y ? w.x : w.w; k = clamp((s.y - s.x) * m * .5 + .5, 0., 1.); }
    float4 u = thin(b.b) * (1. - k); c *= k; c = c + u * (1. - c.a);
  } else if (kind == LINE) { float2 a = b.own.xy, d = b.own.zw - a; float l = length(d); d /= max(l, 1e-4); float2 q = p - a; float s = dot(q, d); c *= clamp(b.is.y * .5 + .5 - abs(dot(q, float2(-d.y, d.x))), 0., 1.) * clamp(min(s, l - s) + .5, 0., 1.); }
  else if (kind == RING) c *= clamp(b.own.w * .5 + .5 - abs(length(p - b.own.xy) - b.own.z), 0., 1.);
  else {
    float2 u = float2((p.x - b.own.x) / b.own.z - .5, (p.y - b.own.y) / b.own.z), m = float2(u.y * 2. + u.x, u.y * 2. - u.x) * b.is.y; // the tile under this pixel
    if (kind == LAND) { if (any(lessThan(m, float2(0.))) || any(greaterThan(m, float2(b.is.y)))) discard; return thin(textureLod(image, m / b.is.y, 0.)); }
    float k = b.own.z / b.is.y * .4472136;
    if (kind == GLOOM) { float q = k / (b.own.w * 1.41421356); float2 lo = m * q, hi = (m - b.is.y) * q; return c * (bell(lo.x) - bell(hi.x)) * (bell(lo.y) - bell(hi.y)) * .25; }
    float2 e = min(m - b.at.xy, b.at.xy + b.at.zw - m) * k + .5; c *= clamp(e.x, 0., 1.) * clamp(e.y, 0., 1.);
  }
  return c;
}
void main() {
  Bit b = bit(piece); float4 c = laid(b);
  if (b.is.w > 0.) c.rgb = mix(c.rgb, float3(dot(c.rgb, float3(.2126, .7152, .0722))), b.is.w);
  c.rgb = min(c.rgb * b.is.z, float3(c.a)); paper = c;
}
#endif
/// Lays what was painted apart over the rest, as one piece.
#ifdef layer_fragment
uniform sampler2D t;
uniform float a;
void main() { paper = texelFetch(t, int2(pos.xy), 0) * a; }
#endif
