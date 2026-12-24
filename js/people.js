// Soldiers, villagers and riders: simple bodies dressed in the painted sheet from livery.js. Faces, folds,
// mail, plate and heraldry are paint; only the outline is modelled. +Z is forward, the ground is y = 0, 1 unit = 1 tile.
import { M, A, shade } from './geo.js';

export const SKIN = '#c98f66', STEEL = '#8f959b', DARK = '#2b2a2c', BRONZE = '#a8762f', GOLD = '#d3a13a', LEATHER = '#5a3a22', WOOD = '#6b4526', BONE = '#d9cfae', WHITE = '#fff';
const TAU = 6.2832, sin = Math.sin, cos = Math.cos, BLADE = '#cdd2d6', TEAM = { c: WHITE, team: 1 }, mid = (a, b, t) => a + (b - a) * t, along = (L, t) => { t = Math.min(1, Math.max(0, t)) * (L.length - 1); const i = Math.min(L.length - 2, t | 0); return mid(L[i], L[i + 1], t - i); };
const around = (u, r, rz = r) => [sin(u * TAU) * r, -cos(u * TAU) * rz];                              // u = .5 is the front

// skirts, coats and robes: a flared tube of cloth that ripples towards the hem
export function skirt(g, y0, y1, r0, r1, o = {}) {
  g.mark('skirt'); const n = o.folds || 7, step = o.step ?? 1, dz = o.dz || 0, nu = (o.nu || 20) / 2;
  // each half follows its own leg, so a stride lifts the cloth and never pokes through it
  for (const h of [0, .5]) { const leg = o.still ? {} : { a: [h ? A.LEGR : A.LEGL, h ? -.07 : .07, .38, 0], W: (u, v) => Math.min(1, Math.abs(sin((h + u / 2) * TAU)) * 1.7) * Math.min(1, (1 - v) * 1.25) * .95 * step }; g.grid(nu, 4, (t, v) => { const u = h + t / 2, w = 1 - v, r = mid(r0, r1, Math.pow(v, 1.3)) + sin(u * TAU * n + 1) * .011 * w, [x, z] = around(u, r, r * .86); return [x, mid(y0, y1, v) + sin(u * TAU * n + 2) * .006 * w, z + dz * w]; }, { flip: 1, cell: 'skirt', ...o, ...leg, at: (t, v) => [h + t / 2, v] }); }
  return g;
}
// cloak from the shoulders: hangs clear of the back on foot, spreads over the saddle on a rider
export function cloak(g, o = {}) {
  const L = o.len || .44, sat = o.seated; g.mark('cape').grid(8, 6, (u, v) => { const d = 1 - v, x = u * 2 - 1, w = mid(.125, sat ? .2 : .19, d), y = sat ? .155 * sin(Math.min(1, d * 1.7) * 1.5708) + .05 * d : d * L, z = sat ? .05 * d + .33 * Math.pow(d, 1.7) : Math.pow(d, .8) * .13; return [-x * w, .632 - y - (1 - x * x) * .01 * v, -.088 - z + x * x * .075 * (1 - d * .4) + sin(u * 15 + 1) * .014 * d]; }, { cell: 'cloth', back: { c: shade(o.c || '#d8d8d8', .7) }, a: [A.CAPE, 0, .62, -.09], W: (u, v) => Math.pow(1 - v, .8) * (sat ? .3 : 1), ...o });
  for (const s of [1, -1]) g.ball(s * .1, .628, .045, .019, .019, .012, { c: GOLD, m: M.METAL, s: 6, k: 4 });
}
// head and neck; the face is painted on
export function head(g, cell = 'face') {
  g.tube([[0, .635, 0, .043, .042], [0, .668, .004, .039, .042], [0, .684, .015, .05, .056], [0, .708, .015, .064, .072], [0, .742, .01, .071, .08], [0, .776, .004, .073, .082], [0, .806, 0, .064, .072], [0, .828, -.003, .043, .048], [0, .838, -.004, .012, .014]], { cell, vy: [.635, .84], s: 14 });
  if (cell !== 'skull') g.ball(0, .727, .089, .011, .017, .013, { cell: 'bare', vr: [.48, .6], s: 6, k: 4 });
}
function helmet(g, o) {
  const c = o.helmC || STEEL, P = { c, m: M.PAINTM, s: 14 };
  switch (o.helm) {
    case 'great': g.tube([[0, .652, .008, .079, .086], [0, .7, .008, .086, .096], [0, .765, .006, .089, .099], [0, .808, .004, .085, .094], [0, .832, .002, .06, .067], [0, .842, 0, .014, .014]], { ...P, cell: 'greatHelm', vy: [.652, .845], s: 16 }); break;
    case 'kettle': g.tube([[0, .765, 0, .148, .152], [0, .776, 0, .142, .146], [0, .79, 0, .094, .1], [0, .822, 0, .084, .09], [0, .855, 0, .058, .062], [0, .872, 0, .012, .012]], { ...P, cell: 'dome' }); break;
    case 'horn': g.tube([[0, .77, 0, .079, .089], [0, .79, 0, .08, .09], [0, .824, 0, .07, .078], [0, .852, 0, .045, .05], [0, .866, 0, .01, .01]], { ...P, cell: 'dome' }); g.box(0, .722, .092, .018, .06, .01, { c, m: M.METAL, t: 1.2 }); for (const s of [1, -1]) g.tube([[s * .072, .81, 0, .021, .021], [s * .115, .825, .004, .018, .018], [s * .142, .865, .01, .012, .012], [s * .14, .92, .014, .003, .003]], { c: (t) => shade('#e6dcc0', 1 - t * .45), s: 6 }); break;
    case 'spike': g.tube([[0, .768, 0, .08, .09], [0, .79, 0, .082, .092], [0, .83, 0, .066, .073], [0, .87, 0, .034, .036], [0, .95, 0, .006, .006]], { ...P, cell: 'dome' }); g.grid(14, 2, (u, v) => { const [x, z] = around(u * .66 - .33, mid(.112, .083, v), mid(.1, .09, v)); return [x, mid(.615, .775, v), z]; }, { c, m: M.PAINTM, cell: 'mail', at: (u, v) => [u * .16 + .16, v * .5], flip: 1, back: { c: '#222' } }); break;
    case 'kabuto': g.tube([[0, .764, 0, .083, .094], [0, .79, 0, .087, .097], [0, .826, 0, .073, .08], [0, .852, 0, .044, .048], [0, .864, 0, .01, .01]], { ...P, cell: 'kabuto' }); g.grid(14, 3, (u, v) => { const [x, z] = around(u * .7 - .35, mid(.15, .086, v), mid(.14, .093, v)); return [x, mid(.655, .782, v), z]; }, { c, team: 1, m: M.PAINTM, cell: 'lamellar', at: (u, v) => [u, v * .45], flip: 1, back: { c: '#222' } }); for (const s of [1, -1]) g.tube([[s * .012, .795, .1, .016, .007], [s * .05, .825, .108, .016, .006], [s * .085, .885, .108, .011, .005], [s * .095, .95, .1, .002, .002]], { c: GOLD, m: M.METAL, s: 6 }); g.ball(0, .795, .1, .02, .02, .01, { c: GOLD, m: M.METAL, s: 8, k: 4 }); break;
    case 'cap': g.tube([[0, .76, -.004, .078, .086], [0, .79, 0, .08, .089], [0, .824, 0, .067, .075], [0, .85, 0, .038, .042], [0, .858, 0, .008, .008]], { cell: 'jerkin', vr: [.3, .75], s: 14 }); for (const s of [1, -1]) g.ball(s * .072, .735, .004, .014, .04, .026, { cell: 'jerkin', vr: [.4, .7], s: 6, k: 4 }); if (o.goggles) { g.tube([[0, .787, .001, .084, .094], [0, .799, .001, .083, .093]], { c: '#2e1d12', s: 14, open: 1 }); for (const s of [1, -1]) { g.cyl(s * .034, .79, .076, .027, .024, .024, { c: GOLD, m: M.METAL, r: [1.45, 0, 0], s: 10 }); g.cyl(s * .034, .793, .098, .018, .016, .004, { c: '#9fd4e0', m: M.METAL, r: [1.45, 0, 0], s: 8 }); } } break;
    case 'straw': g.grid(18, 5, (u, v) => { const r = along([.172, .128, .09, .081, .055, .004], v), h = along([0, .018, .034, .062, .086, .093], v), [x, z] = around(u, r); return [x, .772 + h + sin(u * TAU * 3) * .008 * (1 - v), z]; }, { flip: 1, ...TEAM, cell: 'straw', at: (u, v) => [u, along([0, .4, .64, .78, .9, 1], v)], back: { c: '#b08a50' } }); break;
  }
}
const kite = v => .5 * Math.min(1, Math.pow(Math.max(0, v) / .62, .62)), wood = { cell: 'wood', c: '#b0a090', team: 0, m: 0 };
function shieldOn(g, type, a) {
  const o = { ...TEAM, a, back: wood }; g.mark('shield').at(type === 'round' ? .247 : .238, .435, type === 'round' ? .137 : .142, k => {
    if (type === 'round') k.grid(18, 3, (u, v) => { const [x, z] = around(u, .172 * (1 - v)); return [x, z, .036 * (1 - Math.pow(1 - v, 2)) + (v > .6 ? .02 : 0)]; }, { ...o, cell: 'buckler', at: (u, v) => { const [x, z] = around(u, .5 * (1 - v)); return [.5 + x, .5 + z]; } });
    else k.grid(8, 7, (u, v) => { const x = (u * 2 - 1) * kite(v) * .275; return [x, (v - .55) * .4, .02 - x * x * 2.2]; }, { ...o, cell: 'kite', at: (u, v) => [.5 + (u * 2 - 1) * kite(v), v] });
  }, { ry: type === 'round' ? .95 : .8, rx: -.06 });
}
// what the trunk, arms and legs wear
const DRESS = {
  tunic: { torso: 'tunic', arm: 'sleeve' }, work: { torso: 'tunic', arm: 'bare' }, jerkin: { torso: 'jerkin', arm: 'sleeve' }, fur: { torso: 'fur', arm: 'bare' }, robe: { torso: 'robe', arm: 'sleeve', long: 1 },
  mail: { torso: 'mail', arm: 'mailArm', metal: 1 }, plate: { torso: 'plate', arm: 'plateArm', metal: 1, greaves: 1 }, lamellar: { torso: 'lamellar', arm: 'plateArm', metal: 1, greaves: 1 },
};
// o: weapon, shield, helm, cape, seated, tunic colour, armour colour, dress, beard, hood
export function human(g, o = {}) {
  const arm = o.armour, D = DRESS[o.dress || (arm ? o.helm === 'kabuto' ? 'lamellar' : o.helm === 'great' ? 'plate' : 'mail' : 'tunic')], C = o.tunic ? { c: o.tunic } : TEAM, legC = o.legs || '#6a563f', steel = D.metal ? { c: arm, m: M.PAINTM } : {}, leg = D.greaves ? { cell: 'greave', ...steel, c: shade(arm, .92) } : { cell: 'hose', c: legC }, boot = D.greaves ? { cell: 'greave', ...steel, c: shade(arm, .8) } : { cell: 'boot' };
  const wp = o.weapon, pike = wp === 'spear' || wp === 'lance', armed = wp && wp !== 'none' && wp !== 'bow', bow = wp === 'bow', step = o.still ? 0 : D.long ? .4 : 1, sat = o.seated, wide = o.wide || 0;
  // R: the right arm. G: what its fist holds, turned at the grip first where the weapon needs it. L: the left arm, still while it holds reins
  const R = [pike ? A.PIKE : armed ? A.HOLD : A.ARM, -.155, .6, 0, o.still || sat && !armed && !bow ? 0 : wp === 'staff' ? .25 : 1], L = [A.ARMB, .155, .6, 0, o.still || o.reins ? 0 : o.shield ? .15 : bow ? .12 : 1], foot = (s, x, y, z, q) => g.tube([[x - s * .004, y + .034, z - .042, .024, .024], [x, y + .04, z - .01, .035, .038], [x + s * .003, y + .031, z + .045, .037, .029], [x + s * .006, y + .021, z + .09, .03, .019], [x + s * .006, y + .018, z + .106, .015, .011], [x + s * .006, y + .018, z + .114, .003, .003]], { ...boot, vr: [.25, .5], s: 8, ...q });
  // legs
  g.mark(sat ? 'seat' : 'leg'); if (sat) for (const s of [1, -1]) { const W = (a, b) => mid(a, b, wide); // the broader the back, the further the knees spread
    g.tube([[s * W(.225, .285), W(.19, .245), W(.1, .14), .043, .043], [s * W(.205, .25), W(.29, .315), W(.13, .15), .05, .05], [s * .14, .35, .07, .06, .058], [s * .06, .365, 0, .062, .06]], { ...leg, s: 8 }); g.tube([[s * W(.228, .375), W(.06, .125), W(.055, .1), .034, .037], [s * W(.228, .335), W(.13, .185), W(.07, .115), .041, .045], [s * W(.222, .28), W(.2, .25), W(.1, .14), .05, .051]], { ...boot, s: 8 }); foot(s, s * W(.228, .385), W(.01, .075), W(.075, .12), {}); }
  else for (const [s, l, k] of [[1, A.LEGL, A.SHINL], [-1, A.LEGR, A.SHINR]]) { const a = [l, s * .07, .38, 0, step]; g.tube([[s * .075, .185, .01, .043, .046], [s * .073, .25, .008, .049, .055], [s * .06, .32, 0, .05, .056], [s * .05, .365, 0, .036, .036]], { ...leg, vr: [0, 1], s: 9, a }); const b = { a: [k, s * .075, .2, .01, step], b: a }; g.tube([[s * .076, .035, -.006, .034, .038], [s * .076, .09, -.004, .036, .042], [s * .076, .155, .002, .047, .052], [s * .076, .218, .008, .053, .056], [s * .076, .222, .008, .044, .046]], { ...boot, vy: [.0, .225], s: 9, ...b }); foot(s, s * .078, 0, 0, b); }
  // trunk, belt and skirt
  g.mark('trunk').tube([[0, .345, 0, .106, .084], [0, .4, 0, .103, .082], [0, .46, .003, .113, .088], [0, .525, .007, .131, .096], [0, .578, .003, .143, .09], [0, .612, -.003, .128, .077], [0, .638, -.004, .085, .06], [0, .655, -.002, .047, .045]], { ...C, ...steel, ...(D.metal ? { team: 1 } : {}), cell: D.torso, s: 16, vy: [.36, .655] });
  if (D.long) skirt(g, .05, .4, .185, .108, { ...C, cell: 'robe', folds: 8, nu: 24, step }); else if (o.seated) skirt(g, .27, .39, .2, .108, { ...C, still: 1 }); else skirt(g, D.metal ? .235 : .215, .39, .16, .108, { ...C, step });
  g.mark('belt').tube([[0, .37, 0, .122, .105], [0, .407, 0, .114, .095]], { c: '#4a2d19', s: 14, open: 1 }); g.box(0, .369, .1, .038, .036, .01, { c: GOLD, m: M.METAL }); if (!D.metal && !D.long) g.box(-.085, .335, .066, .05, .06, .03, { cell: 'jerkin', r: [0, -.7, 0], t: .85 });
  // head
  g.mark('head'); if (o.hood) { const c = { c: o.hood }; g.tube([[0, .53, -.004, .163, .122], [0, .575, -.004, .152, .115], [0, .625, -.004, .118, .1], [0, .66, 0, .09, .09], [0, .705, .003, .091, .099], [0, .765, 0, .095, .104], [0, .815, -.012, .08, .088], [0, .85, -.034, .046, .056], [0, .864, -.075, .012, .016], [0, .864, -.09, .002, .002]], { ...c, cell: 'hood', vy: [.545, .862], s: 18, open: 1 }); }
  else { head(g, o.beard ? 'elder' : o.face || 'face'); helmet(g, o); }
  if (o.beard) g.tube([[0, .7, .058, .046, .03], [0, .66, .08, .046, .03], [0, .6, .1, .032, .022], [0, .54, .108, .006, .006]], { c: (t, a) => shade(o.beard, .75 + .3 * Math.pow(Math.abs(sin(a * 3.5)), .6)), m: M.FUR, s: 9 });
  if (o.plume) g.flag(0, .97, -.02, .22, .08, { tail: .1 }); if (o.cape) cloak(g, { ...(o.cape === true ? TEAM : { c: o.cape }), seated: o.seated });
  // arms
  const h = armed ? sat ? [-.285, .475, .16] : [-.225, .44, .17] : sat && !bow ? [-.05, .43, .2] : [-.2, .42, .13], l = bow ? [.2, o.seated ? .6 : .54, .275] : o.reins ? [.03, .44, .22] : [.2, .43, .1], S = D.metal ? { ...steel } : o.sleeve ? { c: o.sleeve } : C, glove = D.metal ? { c: shade(arm, .75), m: M.METAL } : { cell: 'bare', vr: [.46, .62] };
  g.mark('arm'); for (const [s, p, e, a] of [[-1, h, armed ? sat ? [-.24, .5, .02] : [wp === 'javelin' ? -.168 : -.215, .485, .02] : [-.208, .49, .0], R], [1, l, bow ? [.23, l[1] - .02, .1] : [.208, .49, .0], L]]) {
    const c = p.map((v, i) => v + (e[i] - v) * .17); g.tube([[...c, .025, .026], [mid(p[0], e[0], .5), mid(p[1], e[1], .5) - .004, mid(p[2], e[2], .5), .034, .035], [...e, .037, .037], [mid(e[0], s * .16, .55), mid(e[1], .6, .55), mid(e[2], 0, .55), .045, .044], [s * .152, .604, -.002, .05, .046], [s * .1, .622, -.002, .036, .038]], { ...S, cell: D.arm, s: 9, a }); g.mark('hand').ball(...p, .033, .036, .037, { ...glove, s: 8, k: 6, a }).mark('arm');
    if (D.greaves) { g.ball(s * .158, .598, -.002, .071, .056, .072, { ...steel, cell: 'plateArm', vr: [.4, 1], s: 12, k: 6, a }); }
  }
  // gear
  const [x, y, z] = h, a = g.joints({ a: R }).a, metal = { c: BLADE, m: M.METAL }; g.mark('gear');
  if (wp === 'sword') g.at(x, y, z, k => { const n = o.len || .44; k.box(0, .03, 0, .036, n * .82, .011, { ...metal, t: .8, a }); k.box(0, .03 + n * .82, 0, .029, n * .15, .0088, { ...metal, t: .05, a }); k.box(0, .04, .0055, .008, n * .7, .002, { c: '#8f979e', m: M.METAL, a }); k.box(0, .018, 0, .12, .018, .024, { c: GOLD, m: M.METAL, a }); k.rod([0, -.055, 0], [0, .02, 0], .012, { c: LEATHER, a }); k.ball(0, -.064, 0, .018, .018, .018, { c: GOLD, m: M.METAL, s: 6, k: 4, a }); }, { rx: .55 });
  if (wp === 'sabre') { g.tube([[x, y + .03, z + .01, .009, .02], [x, y + .12, z + .06, .008, .022], [x, y + .24, z + .1, .008, .024], [x, y + .36, z + .11, .007, .026], [x, y + .47, z + .085, .006, .022], [x, y + .56, z + .03, .003, .004]], { ...metal, s: 6, a: R }); g.box(x, y + .032, z + .012, .075, .014, .06, { c: GOLD, m: M.METAL, a: R }); g.rod([x, y + .04, z + .012], [x, y - .055, z - .02], .014, { c: LEATHER, a: R }); }
  // spears stand upright in the fist; a rider rests the butt by the stirrup, above the animal's back
  if (pike) { const n = o.len || .8, lance = wp === 'lance', t = o.seated ? .3 : .16, lo = o.seated ? -.05 / n : -.36, q = k => [x, y + n * k, z + n * k * t]; g.tube([[...q(lo), .012, .012], [...q(.75), .012, .012]], { cell: 'wood', s: 6, a: R }); g.tube([[...q(.73), .014, .014], [...q(.77), .03, .012], [...q(.83), .02, .009], [...q(.93), .002, .002]], { ...metal, s: 6, a: R }); if (lance) g.cyl(x, y + .045, z + .045 * t, .05, .018, .06, { c: STEEL, m: M.METAL, a: R, r: [t, 0, 0] }); else g.ball(...q(.71), .024, .02, .024, { ...TEAM, m: M.CLOTH, s: 6, k: 4, a: R }); if (o.pennant) g.flag(...q(.7), .34, .14, { b: R }); }
  if (wp === 'halberd') { g.tube([[x, y - (o.seated ? .08 : .3), z - .01, .013, .013], [x, y + .56, z + .06, .013, .013]], { cell: 'wood', s: 6, a: R }); g.box(x, y + .4, z + .1, .015, .14, .12, { ...metal, a: R }); g.cone([x, y + .54, z + .055], [x, y + .7, z + .07], .018, { ...metal, a: R }); }
  if (bow) { const X = l[0], Y = l[1] - .56, w = X - .035, b = (y, z, r, x = X) => [x, Y + y, z, r, r * .92]; g.tube([b(.24, .19, .006, w), b(.3, .25, .012, X - .015), b(.42, .29, .015), b(.56, l[2], .017), b(.7, .29, .015), b(.82, .25, .012, X - .015), b(.88, .19, .006, w)], { cell: 'wood', c: '#d0b090', s: 6, a: L }); g.rod([w, Y + .25, .19], [w, Y + .87, .19], .003, { c: '#e9e0c8', s: 3, a: L }); g.mark('pack').tube([[-.075, .38, -.13, .036, .036], [.04, .62, -.145, .046, .046]], { cell: 'jerkin', s: 9 }); for (let i = 0; i < 4; i++) { const p = [.028 + i * .012, .6, -.15 + (i % 2) * .02], q = [.075 + i * .02, .73 + (i % 2) * .02, -.158 + (i % 2) * .025]; g.rod(p, q, .005, { c: '#c9a878', s: 3 }); g.box(q[0], q[1] - .03, q[2], .022, .045, .022, { c: i % 2 ? '#efe6d0' : '#b8402c', r: [0, .7, -.35], t: .4 }); } }
  if (wp === 'staff') { const w = { a: [A.WRIST, x, y, z, R[4]], b: R }; g.tube([[x, sat ? y - .09 : .02, z, .013, .013], [x, y + .06, z + .006, .015, .015], [x, .94, z, .017, .017]], { cell: 'wood', s: 6, ...w }); for (const s of [1, -1]) g.tube([[x, .93, z, .013, .013], [x + s * .055, .985, z, .011, .011], [x + s * .045, 1.06, z, .003, .003]], { c: BONE, s: 5, ...w }); g.ball(x, 1.02, z, .034, .045, .034, { c: '#e59a2c', m: M.GLOW, k: 5, ...w }); }
  if (wp === 'javelin') { const w = { a: [A.JAVELIN, x, y, z], b: R }, q = k => [x - .026, y + k * .94, z + k * .34]; g.tube([[...q(-.34), .01, .01], [...q(.42), .011, .011]], { cell: 'wood', s: 6, ...w }); g.tube([[...q(.4), .012, .012], [...q(.44), .025, .01], [...q(.56), .002, .002]], { ...metal, s: 6, ...w }); }
  if (o.shield) shieldOn(g, o.shield, L);
  return g.mark('');
}
// the risen dead: a painted skull and rib cage on bone limbs
export function skeleton(g) {
  const B = { c: BONE, s: 6 }, bone = (p, q, r, o) => { const m = p.map((k, i) => (k + q[i]) / 2); g.tube([[...p, r * 1.5, r * 1.5], [...p.map((k, i) => mid(k, q[i], .15)), r, r], [...m, r * .85, r * .85], [...q.map((k, i) => mid(k, p[i], .15)), r, r], [...q, r * 1.5, r * 1.5]], { ...B, ...o }); }, R = [A.HOLD, -.14, .6, 0], L = [A.ARMB, .14, .6, 0, .15]; g.mark('leg');
  for (const [s, l, k] of [[1, A.LEGL, A.SHINL], [-1, A.LEGR, A.SHINR]]) { const a = [l, s * .07, .38, 0], b = { a: [k, s * .075, .2, .01], b: a }; bone([s * .06, .38, 0], [s * .072, .2, .012], .018, { a }); bone([s * .072, .2, .012], [s * .074, .035, -.005], .016, b); g.tube([[s * .075, .025, -.03, .018, .018], [s * .078, .022, .05, .026, .014], [s * .08, .014, .1, .02, .008]], { ...B, ...b }); }
  g.mark('trunk').tube([[0, .345, 0, .088, .062], [0, .39, 0, .06, .046], [0, .45, .003, .1, .078], [0, .53, .005, .122, .088], [0, .59, 0, .12, .076], [0, .625, -.004, .07, .05], [0, .65, -.002, .025, .025]], { cell: 'ribs', s: 16, vy: [.3, .65] }); g.mark('head'); head(g, 'skull');
  skirt(g, .2, .39, .145, .094, { ...TEAM, folds: 5 }); g.mark('belt').tube([[0, .368, 0, .108, .094], [0, .402, 0, .104, .092]], { c: '#33241a', s: 12, open: 1 });
  g.mark('arm'); bone([-.128, .592, 0], [-.21, .485, .02], .015, { a: R }); bone([-.21, .485, .02], [-.222, .448, .142], .0125, { a: R }); bone([.128, .592, 0], [.195, .49, 0], .015, { a: L }); bone([.195, .49, 0], [.2, .43, .1], .013, { a: L }); g.mark('hand'); for (const [q, w] of [[[-.225, .44, .17], R], [[.2, .43, .1], L]]) g.ball(...q, .026, .03, .03, { ...B, k: 4, a: w });
  const a = g.joints({ a: R }).a; g.mark('gear').at(-.225, .44, .17, k => { k.box(0, .02, 0, .036, .4, .011, { c: '#8a7f62', m: M.METAL, t: .5, a }); k.box(0, .012, 0, .1, .018, .022, { c: '#6b5a34', m: M.METAL, a }); k.rod([0, -.06, 0], [0, .02, 0], .011, { c: '#33241a', a }); }, { rx: .55 }); shieldOn(g, 'round', L); g.mark('');
}
// seated rider; y is where the ground would be, the saddle is .33 above it
export const rider = (g, x, y, z, s, o) => g.at(x, y, z, k => human(k, { seated: 1, reins: 1, ...o }), { s, bob: .07 });
