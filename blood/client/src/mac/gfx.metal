// The shaders of the TypeScript game, in Metal: packages/models/src/material and apps/web/src/view say why each line is
// as it is. Pictures are kept as OpenGL keeps them, with the first row at the bottom, so every place on a sheet is the same.
#include <metal_stdlib>
using namespace metal;

static float mod(float a, float b) { return a - b * floor(a / b); }
static float3 toS(float3 c) { c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), float3(1. / 2.2)); }
static float h13(float3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
static float n3(float3 x) {
  float3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + float3(1, 0, 0)), f.x), mix(h13(i + float3(0, 1, 0)), h13(i + float3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + float3(0, 0, 1)), h13(i + float3(1, 0, 1)), f.x), mix(h13(i + float3(0, 1, 1)), h13(i + float3(1, 1, 1)), f.x), f.y), f.z);
}
static float h2(float2 p) { return fract(sin(dot(p, float2(12.9898, 78.233))) * 43758.5453); }
/// A texel, or nothing beside the picture.
static float4 at(texture2d<float> t, int2 p) {
  return p.x < 0 || p.y < 0 || p.x >= int(t.get_width()) || p.y >= int(t.get_height()) ? float4(0.) : t.read(uint2(p));
}
constexpr sampler smooth(filter::linear, address::clamp_to_edge);
constexpr sampler painted(filter::linear, mip_filter::linear, max_anisotropy(4), address::clamp_to_edge);

// ---- models

struct Studio {
  float4x4 P, V;
  float4 sun, sunColor, up, sky, ground;
  float time;
};
struct Skin { float4 o, s, r; };
struct Posed { float4x4 m; float4 iA, iT; float4 iE; };
struct Surface {
  float4 position [[position]];
  float3 color, normal, view, vO, vON, vTC;
  float mat, team, clip, flash;
  float2 uv;
};

static float3x3 rX(float a) { float s = sin(a), c = cos(a); return float3x3(1., 0., 0., 0., c, s, 0., -s, c); }
static float3x3 rY(float a) { float s = sin(a), c = cos(a); return float3x3(c, 0., -s, 0., 1., 0., s, 0., c); }
static float3x3 rZ(float a) { float s = sin(a), c = cos(a); return float3x3(c, s, 0., -s, c, 0., 0., 0., 1.); }
static void anim(thread float3 &p, thread float3 &n, float4 pv, float w, float4 iA, float t) {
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
struct Corner {
  float3 p, n, c; float4 aX; float2 aU; float3 P, N;
  Corner(const device float *g, uint v, uint count, Posed i, float time) {
    const device float *a = g + v * 3, *b = g + count * 9 + v * 4, *d = g + count * 21 + v * 2;
    p = P = float3(a[0], a[1], a[2]); a += count * 3; n = N = float3(a[0], a[1], a[2]); a += count * 3; c = float3(a[0], a[1], a[2]);
    float4 aA = float4(b[0], b[1], b[2], b[3]); b += count * 4; float4 aB = float4(b[0], b[1], b[2], b[3]); b += count * 4; aX = float4(b[0], b[1], b[2], b[3]);
    float2 aV = float2(d[0], d[1]); d += count * 2; aU = float2(d[0], d[1]);
    if (aV.x > .5 && abs(aV.x - i.iA.w) > .5) { p = float3(0., -50., 0.); return; }
    float t = time + i.iE.x;
    anim(p, n, aA, aX.x, i.iA, t); anim(p, n, aB, aX.y, i.iA, t); p.y += abs(sin(i.iA.x)) * aV.y * i.iA.y;
  }
};

vertex Surface model_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device float *g [[buffer(0)]], constant uint &count [[buffer(1)]],
                            const device Posed *I [[buffer(2)]], constant Studio &S [[buffer(3)]], constant float &flip [[buffer(4)]]) {
  Posed i = I[k]; Corner c(g, v, count, i, S.time); Surface o;
  float3x3 m = float3x3(i.m[0].xyz, i.m[1].xyz, i.m[2].xyz), V = float3x3(S.V[0].xyz, S.V[1].xyz, S.V[2].xyz);
  o.normal = normalize(V * (m * (c.n / float3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))));
  float4 e = S.V * (i.m * float4(c.p, 1.));
  o.position = S.P * e; o.position.z = (o.position.z + o.position.w) * .5; o.position.y *= flip;
  o.view = -e.xyz; o.color = c.c; o.vO = c.P; o.vON = c.N; o.uv = c.aU; o.mat = c.aX.w; o.team = c.aX.z; o.vTC = i.iT.rgb; o.clip = i.iT.w - c.P.y; o.flash = i.iE.y;
  return o;
}

struct Look { float rough = .88, metal = 0., glow = 0., team; };
/// Greys on the sheet take the garment's dye, colours stay as painted, and the masked parts take the player's colour.
static float3 paint(Surface i, thread Look &g, float3 dye, texture2d<float> sheet) {
  float4 k = sheet.sample(painted, i.uv); float hi = max(k.r, max(k.g, k.b)), lo = min(k.r, min(k.g, k.b));
  float3 c = k.rgb * mix(dye, float3(1.), smoothstep(.06, .22, (hi - lo) / max(hi, .02))); g.team = i.team * k.a;
  return mix(c, i.vTC * (dot(k.rgb, float3(.33)) * 1.2), g.team);
}
static float3 skin(Surface i, float3 c, texture2d<float> t, constant Skin &K) {
  float3 p = float3(abs(i.vO.x - K.o.x), i.vO.yz - K.o.yz), q = p * K.o.w; q.x += 3.;
  float3 r = float3(p.x, p.yz - 3. / K.o.w) / K.r.xyz, w = pow(abs(normalize(i.vON)), float3(3.));
  float4 a = t.sample(painted, q.zy * K.s.zw), b = t.sample(painted, float2(q.z, q.x + K.s.y) * K.s.zw), f = t.sample(painted, float2(q.x + K.s.x, q.y) * K.s.zw);
  float3 e = abs(float3(a.a, b.a, f.a) - r) * K.r.xyz / K.r.z; w *= 1. - smoothstep(float3(.012), float3(.03), e); float s = w.x + w.y + w.z;
  return mix(c, (a.rgb * w.x + b.rgb * w.y + f.rgb * w.z) / max(s, 1e-4), smoothstep(0., .04, s));
}
static float3 surface(Surface i, thread Look &g, float3 c, float time, texture2d<float> hide, constant Skin &K) {
  float3 vO = i.vO; int m = int(i.mat + .5); float3 an = abs(i.vON);
  float2 uv = an.y > max(an.x, an.z) ? vO.xz : (an.x > an.z ? vO.zy : vO.xy); float big = n3(vO * 2.3 + 3.), fine = n3(vO * 13.);
  if (m == 1) { float2 b = uv * float2(2.6, 4.4); float r = floor(b.y); b.x += mod(r, 2.) * .5; float2 f = fract(b); float e = min(min(f.x, 1. - f.x) * 1.6, min(f.y, 1. - f.y)); float id = h13(float3(floor(b.x), r, 1.7)); c *= .84 + .3 * id; c *= mix(.6, 1., smoothstep(.02, .12, e)); }
  else if (m == 2) { float s = fract(uv.x * 5.5); float id = h13(float3(floor(uv.x * 5.5), 3., 1.)); c *= .8 + .35 * id; c *= mix(.62, 1., smoothstep(0., .1, min(s, 1. - s))); c *= .9 + .2 * n3(float3(uv.x * 30., uv.y * 3., 1.)); }
  else if (m == 3) { float a = (an.x > an.z ? vO.z : vO.x); float2 b = float2(a * 6., vO.y * 6.5); float r = floor(b.y); b.x += mod(r, 2.) * .5; float2 f = fract(b); c *= .78 + .34 * h13(float3(floor(b.x), r, 5.)); c *= mix(.62, 1.08, smoothstep(0., .35, f.y)); c *= mix(.8, 1., smoothstep(0., .12, min(f.x, 1. - f.x))); }
  else if (m == 4) c *= .72 + .5 * n3(float3((an.x > an.z ? vO.z : vO.x) * 26., vO.y * 3.5, 2.));
  else if (m == 5) { float t = n3(vO * 22.); c *= .76 + .44 * t; c *= .86 + .26 * big; g.rough = .72; }
  else if (m == 11) { g.rough = .82; return skin(i, c, hide, K); }
  else if (m == 12) { g.rough = .86; return c; }
  else if (m == 13) { g.rough = .42; g.metal = .3; return c * 1.1; }
  else if (m == 6) { g.rough = .34; g.metal = .55; c *= .8 + .4 * n3(vO * float3(9., 5., 9.)); }
  else if (m == 7) { g.glow = 1.; c *= .85 + .3 * sin(time * 5. + vO.x * 7. + vO.y * 5.); }
  else if (m == 8) c *= .8 + .32 * n3(float3(vO.x * 9., vO.y * 3., vO.z * 9.));
  else if (m == 9) { c *= .62 + .66 * n3(vO * 7.5); c *= .85 + .3 * big; }
  else if (m == 10) c *= .7 + .55 * n3(float3(vO.x * 20., vO.y * 7., vO.z * 20.));
  c *= .9 + .2 * big; c *= .94 + .12 * fine; return c;
}
static float3 fresnel(float3 f0, float dotVH) { float f = exp2((-5.55473 * dotVH - 6.98316) * dotVH); return f0 * (1. - f) + f; }
/// What three.js makes of a standard material under one sun and a sky.
static float3 lit(Surface i, thread Look &g, constant Studio &S, constant Skin &K, texture2d<float> hide, texture2d<float> sheet, texture2d<float> dfg, bool ortho) {
  float3 base = i.color; g.team = i.team;
  if (i.mat > 11.5) base = paint(i, g, i.color, sheet); else if (i.team > .01) base = mix(i.color, i.vTC * (dot(i.color, float3(.33)) * 1.15), i.team);
  float3 c = mix(surface(i, g, base, S.time, hide, K), float3(1., .25, .12), i.flash * .6);
  float3 n = normalize(i.normal), V = ortho ? float3(0, 0, 1) : normalize(i.view), L = S.sun.xyz, H = normalize(L + V);
  float3 dxy = max(abs(dfdx(n)), abs(dfdy(n)));
  float rough = min(max(g.rough, .045) + max(max(dxy.x, dxy.y), dxy.z), 1.), a = rough * rough, a2 = a * a;
  float3 diffuse = c * (1. - g.metal), f0 = mix(float3(.04), c, g.metal);
  float NL = saturate(dot(n, L)), NV = saturate(dot(n, V)), NH = saturate(dot(n, H)), VH = saturate(dot(V, H));
  float2 fab = dfg.sample(smooth, float2(rough, NV)).rg; float ess = fab.x + fab.y;
  float vis = .5 / max(NL * sqrt(a2 + (1. - a2) * NV * NV) + NV * sqrt(a2 + (1. - a2) * NL * NL), 1e-6), den = NH * NH * (a2 - 1.) + 1.;
  float3 light = NL * S.sunColor.rgb, out = light * fresnel(f0, VH) * (vis * M_1_PI_F * a2 / (den * den)) * (1. + f0 * (1. / ess - 1.));
  out += light * diffuse * M_1_PI_F * (1. - fresnel(float3(.04), VH));
  float single = .04 * fab.x + fab.y, avg = .04 + .96 * .047619, many = single * avg / (1. - (1. - ess) * avg) * (1. - ess);
  out += mix(S.ground.rgb, S.sky.rgb, .5 * dot(n, S.up.xyz) + .5) * diffuse * M_1_PI_F * (1. - single - many);
  return out + c * g.glow * 1.6 + c * pow(1. - max(0., dot(normalize(i.view), n)), 3.) * .22;
}
/// Alpha of a sheet: 0 empty, .25 shadow, .5 to 1 body, less the more of the player's colour is in it.
fragment float4 bake_fragment(Surface i [[stage_in]], constant Studio &S [[buffer(0)]], constant Skin &K [[buffer(1)]],
                              texture2d<float> hide [[texture(0)]], texture2d<float> sheet [[texture(1)]], texture2d<float> dfg [[texture(2)]]) {
  if (i.clip < 0.) discard_fragment();
  Look g; return float4(toS(lit(i, g, S, K, hide, sheet, dfg, true) * .92), 1. - .5 * g.team);
}
fragment float4 icon_fragment(Surface i [[stage_in]], constant Studio &S [[buffer(0)]], constant Skin &K [[buffer(1)]],
                              texture2d<float> hide [[texture(0)]], texture2d<float> sheet [[texture(1)]], texture2d<float> dfg [[texture(2)]]) {
  Look g; float3 c = lit(i, g, S, K, hide, sheet, dfg, false) * (1.25 / .6);
  c = float3x3(float3(.59719, .07600, .02840), float3(.35458, .90834, .13383), float3(.04823, .01566, .83777)) * c;
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
  c = saturate(float3x3(float3(1.60475, -.10208, -.00327), float3(-.53108, 1.10813, -.07276), float3(-.07367, -.00605, 1.07602)) * c);
  return float4(select(pow(c, float3(.41666)) * 1.055 - .055, c * 12.92, c <= .0031308), 1.);
}

struct Flat { float4 position [[position]]; float clip; };
vertex Flat cast_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device float *g [[buffer(0)]], constant uint &count [[buffer(1)]],
                        const device Posed *I [[buffer(2)]], constant Studio &S [[buffer(3)]]) {
  Posed i = I[k]; Corner c(g, v, count, i, S.time); Flat o; o.clip = i.iT.w - c.P.y;
  float3 at = i.m[3].xyz, l = (i.m * float4(c.p, 1.)).xyz - at; float y = max(l.y, 0.);
  o.position = S.P * S.V * float4(at + float3(l.x + .1289 * y, 0., l.z - .6489 * y), 1.); o.position.y *= -1.; o.position.z = .5;
  return o;
}
fragment float4 cast_fragment(Flat i [[stage_in]]) { if (i.clip < 0.) discard_fragment(); return float4(0., 0., 0., .25); }

// ---- the photograph becomes pixel art

vertex float4 full_vertex(uint v [[vertex_id]]) { return float4(v == 1 ? 3. : -1., v == 2 ? 3. : -1., 0., 1.); }
static float body(texture2d<float> t, int2 p) { return step(.45, at(t, p).a); }
fragment float4 blit_fragment(float4 pos [[position]], texture2d<float> t [[texture(0)]], constant float2 &u [[buffer(0)]]) {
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
    return float4(floor(c * mix(.66, 1., e) * 30. + .5) / 30., a / b);
  }
  return b + s > 1.5 ? float4(0., 0., 0., .25) : float4(0.);
}
fragment float4 shrink_fragment(float4 pos [[position]], texture2d<float> t [[texture(0)]]) {
  int2 p = int2(pos.xy) * 2; float4 c = float4(0.); float b = 0., s = 0.;
  for (int i = 0; i < 4; i++) { float4 x = at(t, p + int2(i & 1, i >> 1)); if (x.a > .45) { c += x; b += 1.; } else if (x.a > .15) s += 1.; }
  return b > 1.5 ? c / b : b + s > 1.5 ? float4(0., 0., 0., .25) : float4(0.);
}
/// Every pixel of the game as a square of the display's.
fragment float4 enlarge_fragment(float4 pos [[position]], texture2d<float> t [[texture(0)]], constant float2 &to [[buffer(0)]]) {
  return float4(t.read(min(uint2(pos.xy / to * float2(t.get_width(), t.get_height())), uint2(t.get_width(), t.get_height()) - 1)).rgb, 1.);
}

// ---- the land

struct Scene {
  float4x4 P, V;
  float4 fog, sun, deep, shal;
  float2 size;
  float zoom, N, time, foggy, kind;
};
static float3 fow(float3 c, float2 w, constant Scene &S, texture2d<float> t) {
  if (S.foggy < .5) return c;
  float2 uv = w / S.N; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return S.fog.rgb;
  float2 f = t.sample(smooth, uv, level(0.)).rg; float e = smoothstep(.15, .85, f.r), v = smoothstep(.1, .9, f.g), g = dot(c, float3(.3, .55, .15));
  c = mix(mix(c, float3(g) * float3(.86, .9, 1.05), .45) * .42, c, v); return mix(S.fog.rgb, c, e);
}
struct Land { float4 position [[position]]; float3 W, N, C; };
static float4 seen(constant Scene &S, float3 p) { float4 c = S.P * S.V * float4(p, 1.); return float4(c.xy, .5, 1.); }
vertex Land ground_vertex(uint v [[vertex_id]], const device packed_float3 *g [[buffer(0)]], constant Scene &S [[buffer(1)]]) {
  Land o; o.W = g[v * 3]; o.N = g[v * 3 + 1]; o.C = g[v * 3 + 2]; o.position = seen(S, o.W); return o;
}
fragment float4 ground_fragment(Land i [[stage_in]], constant Scene &S [[buffer(0)]], texture2d<float> fog [[texture(0)]]) {
  if (i.W.y < -.2 && max(i.W.x, i.W.z) - 1.2247 * (i.W.y + .2) > S.N) discard_fragment();
  float2 q = i.W.xz, g = floor(q * 28.) / 28.; float3 c = i.C;
  float a = n3(float3(q * .9, 1.)), b = n3(float3(g * 6., 4.)), s = n3(float3(g.x * 22. - g.y * 3., g.y * 9. + g.x * 3., 7.)), p = h2(floor(q * 28.));
  if (S.kind < .5) c *= .52 + .22 * a + .30 * b + .34 * s + .16 * (p - .5) + .16 * step(.93, p);
  else if (S.kind < 1.5) { float r = sin((q.x * .8 + q.y * 2.2 + n3(float3(q * .5, 2.)) * 5.) * 4.); c *= .80 + .14 * a + .12 * b + .08 * s + .055 * r + .08 * (p - .5); }
  else { c *= .84 + .12 * b + .08 * s + .05 * (p - .5); c = mix(c, c * float3(.8, .9, 1.05), (1. - a) * .7); }
  c *= mix(1., .6, smoothstep(.02, -.24, i.W.y)); float l = max(0., dot(normalize(i.N), S.sun.xyz)) / S.sun.y; c *= .32 + .68 * pow(l, 1.7);
  c = toS(c * 1.05); c = floor(c * 36. + .5) / 36.; return float4(fow(c, q, S, fog), 1.);
}
vertex Land water_vertex(uint v [[vertex_id]], constant Scene &S [[buffer(1)]]) {
  Land o; o.W = float3((v & 1) * S.N, -.2, (v >> 1) * S.N); o.position = seen(S, o.W); return o;
}
fragment float4 water_fragment(Land i [[stage_in]], constant Scene &S [[buffer(0)]], texture2d<float> fog [[texture(0)]], texture2d<float> height [[texture(1)]]) {
  float3 W = i.W; float2 p = floor(W.xz * 28.) / 28.; float h = height.sample(smooth, (W.xz + .5) / (S.N + 1.)).r * 1.6 - 1.2, dp = clamp((-.2 - h) / .85, 0., 1.), t = floor(S.time * 7.) / 7.;
  float a = n3(float3(p.x * 1.6 + p.y * .6 + t * .2, p.y * 3.4 - p.x * .8 + t * .3, t * .25)), b = n3(float3(p.x * 5. - t * .5, p.y * 9. + t * .4, t * .5));
  float3 c = mix(S.shal.rgb, S.deep.rgb, smoothstep(.05, .85, dp)); c *= .66 + .5 * a + .28 * b; c += float3(.42, .52, .52) * smoothstep(.76, .88, a * .55 + b * .45) * .26;
  float fo = smoothstep(.22, .0, dp + (.5 - a) * .18 + sin(t * 1.1 + n3(float3(p * .6, 1.)) * 9.) * .04); fo *= step(.5, n3(float3(p * 7., t * .4)) + fo * .32); c = mix(c, float3(.86, .92, .9), fo * .8);
  if (S.kind > 1.5) { float ic = step(dp + (n3(float3(p * .9, 3.)) - .5) * .7, .32); c = mix(c, float3(.6, .74, .82) * (.8 + .3 * n3(float3(p * 4., 1.))), ic * .85); }
  c = toS(c * 1.1); c = floor(c * 36. + .5) / 36.; float al = mix(.45, .96, smoothstep(0., .55, dp)); al = max(al, fo * .85) * smoothstep(-.02, .03, -.2 - h + .015);
  al = mix(1., al, smoothstep(.15, .85, fog.sample(smooth, W.xz / S.N).r)); return float4(fow(c, W.xz, S, fog), al);
}

// ---- sprites

struct Sprite { packed_float4 iP, iF; packed_float3 iC; };
/// How many pixels of the full sheet one of this texture stands for, how large that is on the screen, and the sheet's own scale.
struct Sheet { float L, M, K; uint n; };
struct Picture { float4 position [[position]]; float2 U, F; float3 C; float A, H; };
vertex Picture sprite_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device Sprite *I [[buffer(0)]], constant Scene &S [[buffer(1)]],
                             constant Sheet &T [[buffer(2)]], const device float4 *tab [[buffer(3)]], texture2d<float> fog [[texture(0)]]) {
  Sprite i = I[k]; float4 iP = i.iP, iF = i.iF; uint f = uint(iF.x + .5); float2 corner = float2(v & 1, v >> 1);
  float4 bx = tab[f]; float2 an = tab[T.n + f].xy; an = floor((an + bx.xy) / T.L + .5) * T.L - bx.xy;
  float4 c = S.P * S.V * float4(iP.xyz, 1.); float2 px = floor((c.xy * .5 + .5) * S.size + .5), off = (corner * bx.zw - an) * S.zoom / T.K;
  float s = iP.x + iP.z + iP.w + iF.w * off.x / (S.zoom * 56.) * 1.41421;
  Picture o; o.U = bx.xy + corner * bx.zw; o.C = float3(i.iC); o.A = iF.y; o.H = iF.z;
  o.F = S.foggy > .5 ? fog.sample(smooth, iP.xz / S.N, level(0.)).rg : float2(1.);
  o.position = float4((px + off) / S.size * 2. - 1., 1. - (s + 4.) / (2. * S.N + 12.), 1.); return o;
}
/// Mixes the four pixels around a place. Empty, shadow and body do not mix: the most common of them wins.
static float4 look(texture2d<float> t, constant Sheet &T, float2 u) {
  float2 p = u / T.L - .5, b = floor(p), f = p - b, g = clamp((f - .5) * max(1., T.M) + .5, 0., 1.); float4 c = float4(0.); float wb = 0., wc = 0., ws = 0.;
  for (int i = 0; i < 4; i++) {
    int2 o = int2(i & 1, i >> 1); float4 x = at(t, int2(b) + o); float2 k = mix(1. - f, f, float2(o)), q = mix(1. - g, g, float2(o)); float w = k.x * k.y, v = q.x * q.y + 1e-4;
    if (x.a > .45) { wb += w; wc += v; c += x * v; } else if (x.a > .15) ws += w;
  }
  return wb >= .5 ? c / wc : wb + ws >= .5 ? float4(0., 0., 0., .25) : float4(0.);
}
static float inner(texture2d<float> t, constant Sheet &T, float2 u) {
  float2 e = float2(max(T.L, T.L / T.M), 0.);
  return min(min(body(t, int2(floor((u + e.xy) / T.L))), body(t, int2(floor((u - e.xy) / T.L)))), min(body(t, int2(floor((u + e.yx) / T.L))), body(t, int2(floor((u - e.yx) / T.L)))));
}
static float3 dimmed(float3 c, float2 F) {
  float e = smoothstep(.2, .8, F.r), v = smoothstep(.15, .85, F.g); return mix(mix(c, float3(dot(c, float3(.33))), .4) * .5, c, v) * e;
}
#define SPRITE(name) fragment float4 name(Picture i [[stage_in]], constant Sheet &T [[buffer(0)]], texture2d<float> map [[texture(0)]])
SPRITE(body_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .45) discard_fragment(); float k = clamp((1. - t.a) * 2., 0., 1.), l = dot(t.rgb, float3(.33));
  float3 c = mix(t.rgb, i.C * (.18 + l * 1.02) + max(0., l - .72) * .6, smoothstep(.15, .6, k)); return float4(dimmed(mix(c, float3(1., .42, .3), i.H), i.F), i.A);
}
SPRITE(shadow_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .15 || t.a > .45) discard_fragment(); return float4(.02, .03, .06, .42 * i.A * smoothstep(.2, .8, i.F.r));
}
SPRITE(ghost_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .45) discard_fragment();
  return inner(map, T, i.U) < .5 ? float4(mix(i.C, float3(1.), .75), .95) : float4(mix(i.C, t.rgb, .45), .62);
}
SPRITE(seen_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .45) discard_fragment(); bool edge = inner(map, T, i.U) < .5;
  return float4(dimmed(edge ? mix(i.C, float3(1.), .6) : mix(i.C, t.rgb * 1.15, .75), i.F), (edge ? .85 : .5) * i.A);
}
SPRITE(plan_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .45) discard_fragment(); float3 k = i.H > .1 ? float3(1., .36, .26) : float3(.62, 1., .66);
  return inner(map, T, i.U) < .5 ? float4(k, .95) : float4(mix(k, t.rgb, .55), .5);
}
SPRITE(rim_fragment) {
  float4 t = look(map, T, i.U); if (t.a < .45 || inner(map, T, i.U) > .5) discard_fragment(); return float4(mix(i.C, float3(1.), .8), .85);
}

// ---- dust, lines and rings

struct Mark { float4 position [[position]]; float4 c; float2 u; float s; };
static float2 square(uint v) { return float2(v & 1 ? 1. : -1., v >> 1 ? 1. : -1.); }
vertex Mark dot_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device float4 *I [[buffer(0)]], constant Scene &S [[buffer(1)]]) {
  float4 a = I[k * 2]; Mark o; o.c = I[k * 2 + 1]; o.u = square(v); o.s = a.x * 3. + a.z; o.position = seen(S, a.xyz); o.position.xy += o.u * a.w * 56. * S.zoom * 2. / S.size; return o;
}
fragment float4 dot_fragment(Mark i [[stage_in]]) {
  float2 q = floor(i.u * 9. + .5) / 9.; float a = i.c.a > 1.5 ? step(length(i.u), 1.) : smoothstep(1., .2, length(q) + (n3(float3(q * 2.2, i.s)) - .5) * .8) * i.c.a;
  a = floor(a * 4. + .5) / 4.; if (a < .1) discard_fragment(); return float4(i.c.rgb, min(1., a));
}
vertex Mark line_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device float4 *I [[buffer(0)]], constant Scene &S [[buffer(1)]]) {
  float4 f = I[k * 3], t = I[k * 3 + 1]; float2 a = seen(S, f.xyz).xy * S.size * .5, b = seen(S, t.xyz).xy * S.size * .5, d = normalize(b - a + float2(1e-4)), u = square(v);
  Mark o; o.c = I[k * 3 + 2]; o.position = float4((mix(a, b, u.x * .5 + .5) + float2(-d.y, d.x) * u.y * max(.75, f.w * .5 * S.zoom)) * 2. / S.size, .5, 1.); return o;
}
fragment float4 plain_fragment(Mark i [[stage_in]]) { return i.c; }
/// A ring, the shadow of a flyer, a square, or a square that is filled too. Lines have the same width at every zoom.
vertex Mark mark_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device float4 *I [[buffer(0)]], constant Scene &S [[buffer(1)]], constant uint &kind [[buffer(2)]]) {
  float4 at = I[k * 2], c = I[k * 2 + 1]; uint n = kind == 0 ? 48 : kind == 1 ? 20 : 4, edge = kind == 1 ? 0 : n * 6, i = v / 6, j = v % 6; bool fill = v >= edge, in = fill ? kind != 1 : j == 2 || j == 3 || j == 5;
  float solid = kind == 1 ? .34 : fill ? .2 : 1.; if (fill) { i = (v - edge) / 3; j = (v - edge) % 3; }
  uint q = fill ? (j == 0 ? 0 : i + j) : (i + (j == 1 || j == 4 || j == 5)) % n; float t = float(q) / n * 2. * M_PI_F;
  float2 p = kind < 2 ? float2(cos(t), sin(t)) : float2(q % 3 == 0 ? -.5 : .5, q < 2 ? -.5 : .5), way = in ? (kind < 2 ? -p : -sign(p)) : float2(0.);
  p = p * float2(at.w, c.a) + way * 2. * max(1., sqrt(S.zoom)) / (S.zoom * 56.);
  Mark o; o.c = float4(c.rgb, solid); o.position = seen(S, at.xyz + float3(p.x, 0., p.y)); return o;
}

// ---- the interface: pieces laid over the field, in pixels of the window

/// Where it is, what it may not leave, two colours, numbers of its own, and which kind it is with its softness, brightness and greyness.
struct Bit { float4 at, clip, a, b, own, is; };
struct Laid { float4 position [[position]]; uint k [[flat]]; };
enum { FILL, SHEET, STONE, IMAGE, ALONG, ROUND, SHADE, EDGE, LINE, RING, MARK, LAND, GLOOM };
vertex Laid laid_vertex(uint v [[vertex_id]], uint k [[instance_id]], const device Bit *B [[buffer(0)]], constant float2 &size [[buffer(1)]]) {
  const device Bit &b = B[k]; float2 u = float2(v & 1, v >> 1), p = b.at.xy + b.at.zw * u; int kind = int(b.is.x);
  if (kind >= MARK) { // from tiles of the map to the small map that lies on its corner
    float2 c = b.at.xy + b.at.zw * .5; float2 q = c + (b.at.zw * .5 + (kind == MARK ? b.is.y / b.own.w : 0.)) * (u * 2. - 1.);
    p = b.own.xy + b.own.z * float2(.5 + (q.x - q.y) / (2. * b.is.y), (q.x + q.y) / (4. * b.is.y));
  }
  Laid o; o.k = k; p = clamp(p, b.clip.xy, b.clip.zw); o.position = float4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); return o;
}
static float4 thin(float4 c) { return float4(c.rgb * c.a, c.a); }
static float bell(float x) { float s = sign(x), a = abs(x); a = 1. + (.278393 + (.230389 + .078108 * (a * a)) * a) * a; a *= a; return s - s / (a * a); }
fragment float4 laid_fragment(Laid i [[stage_in]], const device Bit *B [[buffer(0)]], texture2d<float> sheet [[texture(0)]], texture2d<float> grain [[texture(1)]], texture2d<float> image [[texture(2)]]) {
  constexpr sampler tiled(address::repeat, filter::linear), soft(address::clamp_to_edge, filter::linear, mip_filter::nearest);
  const device Bit &b = B[i.k]; float2 p = i.position.xy; float4 c = thin(b.a); float2 from = p - b.at.xy, to = b.at.xy + b.at.zw - p;
  switch (int(b.is.x)) {
    case FILL: if (b.is.y > 0.) { float2 q = abs(from - b.at.zw * .5) - b.at.zw * .5 + b.is.y; c *= clamp(b.is.y + .5 - length(max(q, 0.)) - min(max(q.x, q.y), 0.), 0., 1.); } break;
    case SHEET: c = sheet.read(uint2(from + b.own.xy)) * c.a * float4(b.a.rgb, 1.); break;
    case STONE: { float3 g = grain.sample(tiled, (p - b.own.xy) / b.own.z).rgb, d = b.a.rgb; c = thin(float4(mix(1. - 2. * (1. - d) * (1. - g), 2. * d * g, step(d, float3(.5))), b.a.a)); break; }
    case IMAGE: { float2 u = (p - b.own.xy) / b.own.zw; float l = floor(max(0., log2(min(image.get_width() / b.own.z, image.get_height() / b.own.w)) + .001)); c = image.sample(soft, u, level(l)) * b.a.a; if (b.is.y > 0.) c *= clamp(from.x / b.at.z / .3, 0., 1.); break; }
    case ALONG: c = mix(thin(b.a), thin(b.b), clamp(((b.own.z > 0. ? p.x : p.y) - b.own.x) / (b.own.y - b.own.x), 0., 1.)); break;
    case ROUND: c = mix(thin(b.a), thin(b.b), clamp(length(p - b.own.xy) / b.own.z, 0., 1.)); break;
    case SHADE: {
      float2 lo = (p - b.own.xy) / (b.is.y * 1.41421356), hi = (p - b.own.xy - b.own.zw) / (b.is.y * 1.41421356);
      if (all(p > b.b.xy) && all(p < b.b.zw)) discard_fragment(); c *= (bell(lo.x) - bell(hi.x)) * (bell(lo.y) - bell(hi.y)) * .25; break;
    }
    case EDGE: { // top and left in one colour, right and bottom in the other, joined on the slant
      float4 w = b.own; float4 d = float4(from.y, to.x, to.y, from.x); bool4 in = d < w; if (!any(in)) discard_fragment(); bool one = in.x || in.w, two = in.y || in.z; float k = one ? 1. : 0.;
      if (one && two) { float2 s = in.x && in.y ? float2(d.x / w.x, d.y / w.y) : in.z && in.w ? float2(d.w / w.w, d.z / w.z) : float2(0., 1.); float m = in.x && in.y ? w.x : w.w; k = clamp((s.y - s.x) * m * .5 + .5, 0., 1.); }
      float4 u = thin(b.b) * (1. - k); c *= k; c = c + u * (1. - c.a); break;
    }
    case LINE: { float2 a = b.own.xy, d = b.own.zw - a; float l = length(d); d /= max(l, 1e-4); float2 q = p - a; float s = dot(q, d); c *= clamp(b.is.y * .5 + .5 - abs(dot(q, float2(-d.y, d.x))), 0., 1.) * clamp(min(s, l - s) + .5, 0., 1.); break; }
    case RING: c *= clamp(b.own.w * .5 + .5 - abs(length(p - b.own.xy) - b.own.z), 0., 1.); break;
    default: {
      float2 u = float2((p.x - b.own.x) / b.own.z - .5, (p.y - b.own.y) / b.own.z), m = float2(u.y * 2. + u.x, u.y * 2. - u.x) * b.is.y; // the tile under this pixel
      if (int(b.is.x) == LAND) { if (any(m < 0.) || any(m > b.is.y)) discard_fragment(); c = image.sample(soft, m / b.is.y); c = thin(c); break; }
      float k = b.own.z / b.is.y * .4472136;
      if (int(b.is.x) == GLOOM) { float q = k / (b.own.w * 1.41421356); float2 lo = m * q, hi = (m - b.is.y) * q; c *= (bell(lo.x) - bell(hi.x)) * (bell(lo.y) - bell(hi.y)) * .25; break; }
      float2 e = min(m - b.at.xy, b.at.xy + b.at.zw - m) * k + .5; c *= clamp(e.x, 0., 1.) * clamp(e.y, 0., 1.); break;
    }
  }
  if (b.is.w > 0.) c.rgb = mix(c.rgb, float3(dot(c.rgb, float3(.2126, .7152, .0722))), b.is.w);
  c.rgb = min(c.rgb * b.is.z, c.a); return c;
}
/// Lays what was painted apart over the rest, as one piece.
fragment float4 layer_fragment(float4 pos [[position]], texture2d<float> t [[texture(0)]], constant float &a [[buffer(0)]]) { return t.read(uint2(pos.xy)) * a; }
