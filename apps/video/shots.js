// The shots. Runs in the page, after lib/rig.js. Times are video seconds; the simulation runs at the game's own
// default speed (1.5) unless a shot says otherwise. Every scene is staged with the game's own buildings, units and
// orders (World.exec); nothing here changes how the game draws or plays.
(() => {
  const BEAT = 1.3633 / 2, H = .4;                       // one beat of the music; spare time recorded after each shot
  const RED = '#c62f1f', BLUE = '#2c5fd0';
  const P = (faction, team, color) => ({ name: faction, faction, color: color || rig.FACTIONS[faction].color, team, ai: null });
  const cfg = (map, size, seed, players) => ({ map, size, seed, start: 'tyrant', popCap: 900, players });
  const duel = (map, size, seed, a = 'iron', b = 'sapphire') => cfg(map, size, seed, [P(a, 1, RED), P(b, 2, BLUE)]);
  // an empty world: no starting towns or scouts, everything explored
  const raze = S => { const w = S.w; for (const b of [...w.blds]) w.removeB(b, true); for (const u of w.units) if (u.owner) { u.dead = 1; w.ents.delete(u.id); } w.units = w.units.filter(u => !u.dead); for (const p of w.players) if (p.id) { p.exp.fill(1); S.rich(p.id); } w.ev.length = 0; };
  const hurt = (b, k) => { b.hp = Math.max(1, b.max * k); };
  const face = (dx, dz) => Math.atan2(dx, dz);

  // ---------------------------------------------------------------- the town, as it stands in each age
  const HOME = { map: 'plains', size: 96, seed: 7, x: 48, z: 48 }, home = () => duel(HOME.map, HOME.size, HOME.seed);
  // [age it appears in, building, x, z from the middle of the town, turned]
  const TOWN = [
    [0, 'tc', -2, -2], [0, 'house', -9, 2], [0, 'house', -9, 5], [0, 'house', -6, 7], [0, 'mill', 4, 4], [0, 'farm', 7, 2], [0, 'farm', 2, 7], [0, 'lumber', -21, 8], [0, 'mining', 9, -3], [0, 'barracks', 4, -9],
    [1, 'house', -12, 4], [1, 'house', -9, 9], [1, 'house', -5, 10], [1, 'farm', 7, 6], [1, 'farm', 3, 11], [1, 'stable', 9, -8], [1, 'range', 4, -14], [1, 'aerie', -7, -9], [1, 'blacksmith', -5, -5], [1, 'market', -12, -2], [1, 'tower', 12, 12], [1, 'tower', -3, 13],
    [2, 'castle', -14, -14], [2, 'siege', 10, -13], [2, 'shrine', -15, -7], [2, 'university', -8, -15], [2, 'house', -13, 12], [2, 'house', -10, 13], [2, 'house', -15, 1], [2, 'farm', 11, 3], [2, 'farm', 11, 8], [2, 'tower', 16, -16], [2, 'tower', -16, 16], [2, 'tower', 16, 16],
    [3, 'wonder', -1, -16], [3, 'house', -15, 8], [3, 'house', -6, 14], [3, 'house', 14, -9], [3, 'house', 14, -12], [3, 'tower', 16, 3], [3, 'tower', 5, 16], [3, 'tower', -16, -16],
  ];
  const town = (S, age, { o = HOME, pid = 1, walls = age >= 2, camp = true } = {}) => {
    S.clear(o.x - 19, o.z - 19, o.x + 19, o.z + 19); const B = {};
    for (const [a, t, x, z, rot] of TOWN) if (a <= age && (camp || t !== 'lumber')) (B[t] ||= []).push(S.bld(t, pid, o.x + x, o.z + z, true, rot || 0));
    if (walls) { // stone walls with two gates, on the sides towards the viewer
      const R = 17, gap = (x, z) => Math.abs(x) <= 1 && z === R || Math.abs(z) <= 1 && x === R; B.wall = [];
      for (let i = -R; i <= R; i++) for (const [x, z] of [[i, -R], [i, R], [-R, i], [R, i]]) if (!gap(x, z) && !S.w.occ[(o.z + z) * S.w.N + o.x + x]) B.wall.push(S.bld('wall', pid, o.x + x, o.z + z));
      B.gate = [S.bld('gate', pid, o.x - 1, o.z + R, true, 0), S.bld('gate', pid, o.x + R, o.z - 1, true, 1)];
    }
    return B;
  };
  // what the land around the home town gives: berries, gold, stone and a wood beside the lumber camp
  const land = (S, o = HOME) => {
    S.clear(o.x - 30, o.z + 1, o.x - 19, o.z + 16); S.clear(o.x + 18, o.z - 8, o.x + 40, o.z + 22);
    for (const [x, z] of [[-5, 2], [-4, 3], [-5, 4], [-3, 4], [-4, 1]]) S.res('berry', o.x + x, o.z + z); for (const [x, z] of [[12, -5], [13, -5], [12, -4], [13, -3], [14, -4]]) S.res('gold', o.x + x, o.z + z); for (const [x, z] of [[12, 0], [13, 0], [13, 1]]) S.res('stone', o.x + x, o.z + z);
    for (let z = 2; z <= 15; z++) for (let x = -30; x <= -24; x++) if ((x * 7 + z * 13 + x * z) % 5 !== 0 && !(x === -24 && z > 6 && z < 11)) S.res('tree', o.x + x, o.z + z);
  };
  // the people of the home town at work
  const people = (S, B, age, o = HOME) => {
    const G = S.g, V = (x, z) => S.unit('villager', 1, o.x + x, o.z + z), used = new Set(), job = (type, n, x, z) => { const L = []; for (let i = 0; i < n; i++) { const r = S.nearest(type, o.x + x, o.z + z, r => used.has(r.id)); if (!r) break; used.add(r.id); const v = V(x + i % 3, z + (i / 3 | 0)); S.on([v], r); L.push(v); } return L; };
    G.farm = B.farm.map(f => { const v = V(f.x - o.x - 2, f.z - o.z); S.on([v], f); return v; }); G.berry = job('berry', 3, -2, 5); G.wood = job('tree', age ? 6 : 4, -22, 11); G.gold = job('gold', age ? 4 : 2, 8, -1); if (age) G.stone = job('stone', 2, 10, 1);
  };
  const march = (S, L, pts, form = 'line') => pts.forEach((p, i) => S.go(L, HOME.x + p[0], HOME.z + p[1], form, 'move', i > 0));
  const patrol = (S, L, x, z) => S.go(L, HOME.x + x, HOME.z + z, 'line', 'patrol');
  const TOWNCAM = { from: [HOME.x - 1, HOME.z - 1, .68], to: [HOME.x - 1, HOME.z - 1, .74] };

  // ---------------------------------------------------------------- one faction's own unit, close and side on
  const ROW = { 2: [[2.6, -1], [-2.6, 1]], 3: [[3.4, -1.1], [0, 1], [-3.6, -.5]], 4: [[3.3, .9], [1.2, -1.2], [-1.2, 1.1], [-3.4, -.9]], 5: [[3.2, 0], [1.5, -1.4], [.7, 1.3], [-1.5, -.2], [-3.2, 1.1]] };
  const mini = (faction, unit, n, map, size, seed, x, z, { color, zoom = 2, gap = 1, up = 1.2, back = 8 } = {}) => ({
    T: BEAT + H, pre: 1.6, speed: 1.2, cfg: cfg(map, size, seed, [P(faction, 1, color), P('iron', 2, RED)]),
    setup(S) {
      raze(S); S.clear(x - 16, z - 22, x + 22, z + 16, r => r.type === 'tree' && (r.x - x) + (r.z - z) < -back);
      const L = S.g.L = ROW[n].map(([a, b]) => S.unit(unit, 1, x + (a + b) * gap * .707, z + (b - a) * gap * .707, face(1, -1))); S.each(L, 40, -40);
      for (const u of L) if (S.U[unit].stealth) u.lastAtk = 1e9; // shown as they are once they have struck, not half hidden
    },
    cam: (t, S) => { const [a, b] = S.mid(S.g.L); return [a - up * .707 + .5, b - up * .707 - .5, zoom]; },
  });

  window.SHOTS = {
    // ============================================================ Nesting Age
    // The town at the start: a hall, three houses, two fields. People at work, a tame herd, one scout.
    n1: {
      T: 6 * BEAT + H, pre: 22, cfg: home(), cam: TOWNCAM,
      setup(S) {
        raze(S); const B = town(S, 0); land(S); people(S, B, 0); const o = HOME;
        for (const [x, z] of [[1, 12], [2, 13], [3, 12], [0, 14], [2, 15]]) S.unit('proto', 0, o.x + x, o.z + z);
        S.g.crew = [S.unit('villager', 1, o.x - 11, o.z + 7), S.unit('villager', 1, o.x - 10, o.z + 7)];
        patrol(S, [S.unit('flanker', 1, o.x + 12, o.z + 8)], -8, 13);
      },
      at: [[-5, S => { const b = S.build(S.g.crew, 'house', HOME.x - 12, HOME.z + 4); if (b) b.prog = .12; }]],
    },
    // People beside the first animals they keep: berry pickers, and a herd brought home.
    n2: {
      T: 5 * BEAT + H, pre: 9, cfg: home(), cam: { from: [HOME.x - 4.6, HOME.z + 4.4, 1.7], to: [HOME.x - 3.6, HOME.z + 5.4, 1.7] },
      setup(S) {
        raze(S); const B = town(S, 0); land(S); people(S, B, 0); const o = HOME;
        const herd = [[-9, 10], [-8, 11], [-10, 12], [-9, 13], [-7, 13]].map(([x, z]) => S.unit('proto', 1, o.x + x, o.z + z)); S.go(herd, o.x - 1, o.z + 6, 'stagger');
        S.go([S.unit('villager', 1, o.x - 10, o.z + 14)], o.x - 2, o.z + 7);
      },
    },
    // Wood falls and a house goes up.
    n3: {
      T: 5 * BEAT + H, pre: 12, cfg: home(), cam: { from: [HOME.x - 21.8, HOME.z + 9.2, 1.6], to: [HOME.x - 21, HOME.z + 10, 1.6] },
      setup(S) {
        raze(S); const B = town(S, 0); land(S); people(S, B, 0); const o = HOME;
        S.g.more = [0, 1, 2, 3].map(i => S.unit('villager', 1, o.x - 22.5 + i % 2, o.z + 6 + (i >> 1) * .8)); S.g.tree = S.g.more.map((v, i) => { const r = S.nearest('tree', o.x - 24, o.z + 5 + i * 1.6, r => S.g.tree?.includes(r)); (S.g.tree ||= []).push(r); S.on([v], r); return r; });
        S.g.crew = [0, 1, 2, 3, 4, 5, 6, 7].map(i => S.unit('villager', 1, o.x - 19.5 + i % 4 * .7, o.z + 12.6 + (i >> 2) * .7));
      },
      at: [[-.45, S => { const b = S.build(S.g.crew, 'house', HOME.x - 20, HOME.z + 11); if (b) b.prog = .04; }], [.5, S => { S.g.tree[0].amt = .01; }], [1.5, S => { S.g.tree[2].amt = .01; }], [2.4, S => { S.g.tree[1].amt = .01; }]],
    },

    // ============================================================ Feather Age
    // The same town, larger: pens, an aerie, a range, towers. Raptor riders leave and scouts circle.
    f1: {
      T: 4 * BEAT + H, pre: 20, cfg: home(), cam: TOWNCAM,
      setup(S) {
        raze(S); const B = town(S, 1); land(S); people(S, B, 1); const o = HOME, G = S.g;
        G.rap = S.squad('flanker', 1, 6, o.x + 12, o.z - 3, { cols: 2, gap: 1.3, face: face(1, 1) }); G.air = [0, 1, 2].map(i => S.unit('skyback', 1, o.x - 8 + i * 2, o.z - 12 + i)); patrol(S, G.air, 6, 6);
        G.bow = S.squad('archer', 1, 8, o.x + 3, o.z - 10, { cols: 4, gap: .8 }); patrol(S, G.bow, -2, 9);
      },
      at: [[-5, S => march(S, S.g.rap, [[22, 6], [30, 30]], 'stagger')]],
    },
    // Raptor riders at a run, past the people who feed them.
    f2: {
      T: 4 * BEAT + H, pre: 3.5, cfg: home(),
      setup(S) {
        raze(S); const o = HOME, G = S.g; S.clear(o.x - 30, o.z - 40, o.x + 40, o.z + 30, r => r.type === 'tree' && (r.x - o.x) + (r.z - o.z) < -15);
        G.rap = [[0, 0], [-1.6, 1.1], [-1.1, -1.7], [-3.4, .3], [-2.9, 2.6], [-2.6, -2.9], [-5, -1.2], [-4.9, 1.9], [-6.6, .4]].map(([a, b]) => S.unit('flanker', 1, o.x - 12 + (a + b) * .707, o.z + 8 + (b - a) * .707, face(1, -1))); S.each(G.rap, 60, -60);
        for (const k of [6, 13, 20, 27]) { const f = S.bld('farm', 1, o.x - 12 + k + 2, o.z + 8 - k + 5), v = S.unit('villager', 1, f.x - 2, f.z); S.on([v], f); }
        S.bld('mill', 1, o.x + 5, o.z - 1); S.bld('house', 1, o.x - 6, o.z - 6); S.bld('house', 1, o.x + 8, o.z - 23); for (let i = 0; i < 6; i++) { const v = S.unit('villager', 1, o.x - 4 + i * 4, o.z + 3.5 - i * 4 + (i % 2)); S.go([v], v.x - 14, v.z + 14); }
        for (const [x, z] of [[4, -10], [5.2, -11], [6, -9.6], [16, -22], [17, -21]]) S.unit('proto', 1, o.x + x, o.z + z);
      },
      cam: (t, S) => { const [a, b] = S.mid(S.g.rap); return [a + 3.4, b - 1.4, 1.75]; },
    },
    // Water: a dock, fishing boats, galleys, and crocodile riders coming ashore.
    f3: {
      T: 4 * BEAT + H, pre: 8, cfg: duel('river', 108, 3), cam: { from: [51.5, 58.5, 1.05], to: [53, 57, 1.05] },
      setup(S) {
        raze(S); const d = S.shore(1, 47, 57, 6); S.bld('dock', 1, d[0], d[1]); S.clear(38, 48, 50, 68, r => r.type === 'tree' && r.x < 44); S.bld('house', 1, 44, 55); S.bld('house', 1, 44, 59); S.bld('tower', 1, 47, 62); S.bld('house', 1, 45, 64);
        for (const [x, z] of [[53, 53], [54, 60], [56, 56], [55, 64], [53, 67]]) S.res('fish', x, z); const fish = [[52, 57], [53, 61], [54, 65]].map(([x, z]) => S.unit('fishingShip', 1, x, z)); fish.forEach(f => S.on([f], S.nearest('fish', f.x, f.z)));
        S.g.gal = [[56, 45], [57.5, 48.5]].map(([x, z]) => S.unit('galley', 1, x, z, 0)); S.g.croc = [0, 1, 2, 3, 4].map(i => S.unit('marshRanger', 1, 61 + (i % 2) * 1.4, 56.5 + i * 1.7, face(-1, 0)));
        for (let i = 0; i < 4; i++) S.go([S.unit('villager', 1, 45 + i * .8, 61 + i)], 47 + i * .5, 53 + i);
      },
      at: [[-3.1, S => S.each(S.g.croc, -17, 0)], [-2, S => S.each(S.g.gal, 0, 34)]],
    },
    // Flyers cross what stops everyone else: water, forest, and a watch tower's arrows.
    f4: {
      T: 4 * BEAT + H, pre: 7.2, cfg: duel('river', 108, 3),
      setup(S) {
        raze(S); S.g.air = [[0, 0], [-2.6, 2.3], [-2.6, -2.3], [-5.2, 4.6], [-5.2, -4.6], [-5.6, 0], [-8, 2.4]].map(([a, b]) => S.unit('skyback', 1, 40 + (a + b) * .707, 62 + (b - a) * .707, face(1, -1))); S.stance(S.g.air, 'passive'); S.each(S.g.air, 60, -60);
        S.clear(60, 36, 70, 48); S.bld('tower', 2, 64, 41); S.bld('tower', 2, 68, 44); S.bld('house', 2, 66, 46); S.squad('archer', 2, 8, 64.5, 44.5, { cols: 4, gap: 1, face: face(-1, 1) });
      },
      cam: (t, S) => { const [a, b] = S.follow(S.g.air); return [a - 2.3, b - 4.6, 1.3]; },
    },

    // ============================================================ Fang Age
    // Stone walls, a castle, siege pens. The Royal Guard rides out of the gate.
    g1: {
      T: 4 * BEAT + H, pre: 20, cfg: home(), cam: TOWNCAM,
      setup(S) {
        raze(S); const B = town(S, 2); land(S); people(S, B, 1); const o = HOME, G = S.g;
        G.guard = S.squad('royalGuard', 1, 8, o.x + 9, o.z - 1, { cols: 2, gap: 1.6, face: face(1, 0) }); G.ram = S.squad('breacher', 1, 2, o.x + 3, o.z - 1.5, { cols: 1, gap: 2.4, face: face(1, 0) });
        G.air = [0, 1, 2].map(i => S.unit('skylancer', 1, o.x - 8 + i * 2, o.z - 12 + i)); patrol(S, G.air, 8, 8);
        G.pike = S.squad('spearman', 1, 12, o.x - 2, o.z + 9, { cols: 4, gap: .8, face: face(0, 1) }); G.sham = [S.unit('shaman', 1, o.x - 13, o.z - 4), S.unit('shaman', 1, o.x - 12, o.z - 3)]; patrol(S, G.sham, -6, 0);
      },
      at: [[-6, S => { march(S, S.g.guard, [[24, -1], [34, 14]], 'box'); march(S, S.g.pike, [[-1, 24], [10, 34]], 'box'); }], [-1, S => march(S, S.g.ram, [[24, -1], [34, 14]])]],
    },
    // Allosaurus lancers meet a line of spears.
    g2: {
      T: 4 * BEAT + H, pre: 3, cfg: home(), cam: { from: [HOME.x - 1.2, HOME.z + 1.2, 1.35], to: [HOME.x + .6, HOME.z - .6, 1.45] },
      setup(S) {
        raze(S); const o = HOME, G = S.g, q = .707, at = (a, b) => [o.x + (a + b) * q, o.z + (b - a) * q]; // a: along the charge (screen right), b: across it (screen down)
        S.clear(o.x - 26, o.z - 26, o.x + 26, o.z + 26, r => r.type === 'tree' && Math.abs(r.x - r.z) % 7 < 2 && Math.abs(r.x + r.z - o.x - o.z) > 14);
        G.red = [[0, 0], [-1.8, -2.2], [-1.4, 2.4], [-3.6, -4.6], [-3.2, .2], [-3.9, 4.7], [-5.6, -2.4], [-5.9, 2.6], [-7.4, -5.2], [-7.8, .4], [-7.6, 5.6], [-9.8, -2.6]].map(([a, b]) => S.unit('royalGuard', 1, ...at(a - 7.6, b), face(1, -1)));
        G.blue = []; for (let i = 0; i < 22; i++) G.blue.push(S.unit('spearman', 2, ...at(2.2 + (i % 2) * 1.1 + ((i * 7) % 5) * .12, (i - 10.5) * .62), face(-1, 1)));
        G.bow = []; for (let i = 0; i < 12; i++) G.bow.push(S.unit('archer', 2, ...at(5.4 + (i % 2) * .9, (i - 5.5) * 1.05), face(-1, 1)));
        S.stance(G.bow, 'stand'); S.each(G.red, 40, -40, 'amove');
      },
    },
    // Triceratops at the gate, stone throwers behind them.
    g3: {
      T: 4 * BEAT + H, pre: 12, cfg: home(), cam: { from: [HOME.x + 20.5, HOME.z + 1, 1.2], to: [HOME.x + 19.5, HOME.z, 1.2] },
      setup(S) {
        raze(S); const o = HOME, G = S.g, B = town(S, 2, { pid: 2, camp: false }); G.gate = B.gate[1]; S.clear(o.x + 18, o.z - 16, o.x + 38, o.z + 18);
        G.ram = S.squad('breacher', 1, 4, o.x + 26, o.z - 1, { cols: 2, gap: 2.2, face: face(-1, 0) }); S.on(G.ram, G.gate);
        G.rock = S.squad('spinethrower', 1, 3, o.x + 25.5, o.z + 6, { cols: 3, gap: 2.4, face: face(-1, 0) }); S.on(G.rock, B.tower.find(t => t.tx === o.x + 16 && t.tz === o.z + 3) || B.wall.find(b => b.tx === o.x + 17 && b.tz === o.z + 4));
        G.foot = S.squad('militia', 1, 24, o.x + 29, o.z - 1, { cols: 4, gap: .85, face: face(-1, 0) }); S.each(G.foot, -6.5, 0);
        G.def = S.squad('archer', 2, 10, o.x + 13, o.z + 1, { cols: 2, gap: .9, face: face(1, 0) }); S.stance(G.def, 'stand');
        hurt(G.gate, .22); for (const b of B.wall) if (b.tx === o.x + 17 && b.tz > o.z + 1 && b.tz < o.z + 8) hurt(b, .12);
      },
      at: [[1.3, S => { hurt(S.g.gate, .004); }], ...[1.35, 1.4, 1.45, 1.5, 1.6, 1.7, 1.8, 2, 2.2, 2.4, 2.6].map(t => [t, S => { if (S.g.gate.dead || !S.w.blds.includes(S.g.gate)) { S.note.gate ??= t; if (!S.g.in) { S.g.in = 1; S.go(S.g.foot, HOME.x + 10, HOME.z - 1, 'stagger'); } } }])],
    },
    // The sea: galleys, fire ships and plesiosaur riders.
    g4: {
      T: 4 * BEAT + H, pre: 3, cfg: duel('isles', 108, 3), cam: { from: [28.8, 46.2, 1], to: [30, 45, 1] },
      setup(S) {
        raze(S); const G = S.g, f = face(1, -1), b = face(-1, 1), q = .707, at = (a, c) => [29.5 + (a + c) * q, 45.5 + (c - a) * q], put = (type, pid, L, dir) => L.map(([a, c]) => { const [x, z] = at(a, c); if (S.ter(x, z) !== 4) rig.log('g4: not deep water', type, a, c); return S.unit(type, pid, x, z, dir); });
        G.red = put('galley', 1, [[-11, -7.5], [-12, -2.5], [-11, 2.5], [-12, 7.5]], f); G.fire = put('fireShip', 1, [[-8, -5], [-8, 0], [-8, 5]], f); G.tide = put('tideRider', 1, [[-5.5, -8], [-6.5, -3.2], [-5.5, 2.4], [-6.5, 7.4], [-9.5, -10.5]], f);
        G.blue = put('galley', 2, [[11, -8], [12, -3.6], [11, .8], [12, 5.2], [11, 9.6]], b); G.bfire = put('fireShip', 2, [[8, -5.6], [8, 3]], b);
        S.each([...G.red, ...G.fire], 30, -30, 'amove'); S.each(G.tide, 30, -30, 'amove'); S.each([...G.blue, ...G.bfire], -30, 30, 'amove');
      },
    },

    // ============================================================ Tyrant Age
    // The finished city, with its Wonder. The host gathers before the gates.
    t1: {
      T: 4 * BEAT + H, pre: 20, cfg: home(), cam: TOWNCAM,
      setup(S) {
        raze(S); const B = town(S, 3); land(S); people(S, B, 1); const o = HOME, G = S.g;
        G.rex = S.squad('tyrantRider', 1, 4, o.x + 9, o.z - 1, { cols: 1, gap: 3, face: face(1, 0) }); G.gun = S.squad('powderback', 1, 3, o.x - 1, o.z + 10, { cols: 1, gap: 2.4, face: face(0, 1) });
        G.air = S.squad('skybomber', 1, 4, o.x - 10, o.z - 14, { cols: 2, gap: 3, face: face(1, 1) }); G.foot = S.squad('militia', 1, 20, o.x + 24, o.z + 4, { cols: 5, gap: .85, face: face(1, 1) }); G.bow = S.squad('archer', 1, 15, o.x + 4, o.z + 24, { cols: 5, gap: .85, face: face(1, 1) });
      },
      at: [[-7, S => { march(S, S.g.rex, [[24, -1], [32, 12]]); march(S, S.g.gun, [[-1, 24], [10, 32]]); march(S, S.g.foot, [[34, 16]], 'box'); march(S, S.g.bow, [[16, 34]], 'box'); }], [-2.5, S => march(S, S.g.air, [[30, 30]], 'stagger')]],
    },
    // The size of them: people, raptors, Allosaurus, Tyrannosaurus and a Brachiosaurus, walking together.
    t2: {
      T: 4 * BEAT + H, pre: 3, cfg: cfg(HOME.map, HOME.size, HOME.seed, [P('iron', 1, RED), P('sapphire', 2, BLUE), P('ivory', 1)]),
      setup(S) {
        raze(S); const o = HOME, G = S.g, f = face(1, -1), q = .707, put = (type, pid, L) => L.map(([a, b]) => S.unit(type, pid, o.x - 12 + (a + b) * q, o.z + 8 + (b - a) * q, f)); // a: the way they walk (screen right), b: towards the viewer
        S.clear(o.x - 34, o.z - 44, o.x + 44, o.z + 34, r => r.type === 'tree' && Math.abs(r.x - o.x + r.z - o.z + 4) > 17);
        G.rex = put('tyrantRider', 1, [[1, 0], [-6, 1.2]]); G.war = put('siegeWarden', 3, [[-2.5, -4]]); G.guard = put('royalGuard', 1, [[6.5, 2], [-10.5, 3]]); G.rap = put('flanker', 1, [[8.2, 3.4], [4.6, 4.2]]);
        G.foot = put('militia', 1, [...Array(22)].map((_, i) => [3.2 - (i >> 1) * 1.15 + (i % 2) * .5, 5.4 + (i % 2) * 1])); G.all = [...G.rex, ...G.war, ...G.guard, ...G.rap, ...G.foot]; S.each(G.all, 60, -60);
      },
      cam: (t, S) => { const [a, b] = S.mid(S.g.rex); return [a - 1.9, b - 7.5, 1.3]; },
    },
    // The siege, wide: cannon beasts, rams and tyrants against a walled city.
    t3: {
      T: 4 * BEAT + H, pre: 16, cfg: home(), cam: { from: [HOME.x + 9, HOME.z + 9, .72], to: [HOME.x + 6, HOME.z + 6, .78] },
      setup(S) {
        raze(S); const o = HOME, G = S.g, B = G.B = town(S, 3, { pid: 2, camp: false }), w = S.w, up = face(-1, -1);
        S.clear(o.x + 18, o.z - 12, o.x + 40, o.z + 40); S.clear(o.x - 12, o.z + 18, o.x + 40, o.z + 40);
        G.gun = [...S.squad('powderback', 1, 4, o.x + 25, o.z + 10, { cols: 4, gap: 3, face: face(-1, 0) }), ...S.squad('powderback', 1, 4, o.x + 10, o.z + 25, { cols: 4, gap: 3, face: face(0, -1) })];
        const T = B.tower.filter(b => b.tx > o.x || b.tz > o.z); G.gun.forEach((u, i) => S.on([u], T[i % T.length]));
        G.ram = [...S.squad('breacher', 1, 3, o.x + 26, o.z - 1, { cols: 1, gap: 2.4, face: face(-1, 0) }), ...S.squad('breacher', 1, 3, o.x - 1, o.z + 26, { cols: 1, gap: 2.4, face: face(0, -1) })]; S.on(G.ram.slice(0, 3), B.gate[1]); S.on(G.ram.slice(3), B.gate[0]);
        G.rex = [...S.squad('tyrantRider', 1, 3, o.x + 30, o.z + 2, { cols: 1, gap: 3, face: face(-1, 0) }), ...S.squad('tyrantRider', 1, 3, o.x + 2, o.z + 30, { cols: 1, gap: 3, face: face(0, -1) })];
        G.foot = [...S.squad('militia', 1, 24, o.x + 30, o.z - 6, { cols: 4, gap: .9, face: face(-1, 0) }), ...S.squad('militia', 1, 24, o.x - 6, o.z + 30, { cols: 4, gap: .9, face: face(0, -1) })]; G.bow = S.squad('archer', 1, 24, o.x + 23, o.z + 23, { cols: 12, gap: .9, face: up });
        G.air = S.squad('skybomber', 1, 5, o.x + 34, o.z + 34, { cols: 5, gap: 3, face: up });
        G.def = [...S.squad('archer', 2, 12, o.x + 14, o.z + 2, { cols: 2, gap: .9, face: face(1, 0) }), ...S.squad('archer', 2, 12, o.x + 2, o.z + 14, { cols: 6, gap: .9, face: face(0, 1) }), ...S.squad('spearman', 2, 12, o.x + 13, o.z - 4, { cols: 2, gap: .9, face: face(1, 0) }), ...S.squad('spearman', 2, 12, o.x - 4, o.z + 13, { cols: 6, gap: .9, face: face(0, 1) })]; S.stance(G.def, 'defensive');
        for (const g of B.gate) hurt(g, .35); for (const b of [...B.tower, ...B.house, B.mill[0], B.stable[0]]) if (b.tx + b.tz > o.x + o.z + 6) hurt(b, .3 + (b.id % 4) * .1);
      },
      at: [[-9, S => { const o = HOME, G = S.g; S.charge(G.foot.slice(0, 24), o.x + 14, o.z - 1); S.charge(G.foot.slice(24), o.x - 1, o.z + 14); S.charge(G.rex.slice(0, 3), o.x + 12, o.z - 1); S.charge(G.rex.slice(3), o.x - 1, o.z + 12); S.charge(G.bow, o.x + 19, o.z + 19); }],
        [-4, S => { const o = HOME, G = S.g; S.on(G.air, G.B.castle[0]); for (const g of G.B.gate) hurt(g, .01); }]],
    },
    // Powder from the sky: each flyer has a building of its own.
    t4: {
      T: 4 * BEAT + H, pre: 3, cfg: home(), cam: { from: [HOME.x + 3.6, HOME.z - 2.9, 1.2], to: [HOME.x + 2.2, HOME.z - 4.3, 1.2] },
      setup(S) {
        raze(S); const o = HOME, G = S.g, B = G.B = town(S, 3, { pid: 2, camp: false }), V = 2.3 * 1.414, up = face(-1, -1);
        // [building, how much of it is left, the second its keg lands]
        G.air = [[B.mining[0], .03, .45], [B.tc[0], .5, .95], [B.barracks[0], .035, 1.45], [B.siege[0], .04, 1.95], [B.market[0], .05, 2.5]].map(([b, k, t]) => { hurt(b, k); const d = (3 + t) * V / 2 + b.r * .7, u = S.unit('skybomber', 1, b.x + d, b.z + d, up); S.on([u], b); return u; });
        G.def = S.squad('archer', 2, 10, o.x + 3, o.z - 4, { cols: 5, gap: 1, face: face(1, 1) }); for (const b of [B.stable[0], B.range[0]]) hurt(b, .4);
      },
    },
    // Cannon galleons open a harbour fort from the water.
    t5: {
      T: 4 * BEAT + H, pre: 4, cfg: duel('isles', 108, 3), cam: { from: [46.2, 49.8, 1.2], to: [45.2, 50.8, 1.2] },
      setup(S) {
        raze(S); const G = S.g, at = (u, v) => [(u + v) / 2, (v - u) / 2]; S.clear(44, 43, 62, 62); G.fort = [S.bld('castle', 2, 50, 48), S.bld('tower', 2, 48, 46), S.bld('tower', 2, 48, 54), S.bld('house', 2, 55, 46), S.bld('house', 2, 55, 52), S.bld('barracks', 2, 54, 55)]; const d = S.shore(2, 45, 57, 5, 0); if (d) G.fort.push(S.bld('dock', 2, d[0], d[1]));
        const sea = (type, L, dir) => L.map(([u, v]) => { const [x, z] = at(u, v); if (S.ter(x, z) !== 4) rig.log('t5: not deep water', type, u, v); return S.unit(type, 1, x, z, dir ?? face(52 - x, 50 - z)); });
        G.ship = sea('cannonGalleon', [[-13, 96], [-5, 88], [4, 86]]); S.stance(G.ship, 'passive'); G.gal = sea('galley', [[-27, 95], [-25.5, 100.5]], face(1, -1)); S.each(G.gal, 5, -5, 'amove'); hurt(G.fort[0], .5); G.fort[1].hp = 150; hurt(G.fort[3], .4);
      },
      at: [[.25, S => S.on([S.g.ship[0]], S.g.fort[0])], [1, S => S.on([S.g.ship[2]], S.g.fort[1])], [1.75, S => S.on([S.g.ship[1]], S.g.fort[0])]],
    },
    // The castle comes down.
    t6: {
      T: 4 * BEAT + 1.2, pre: 5, cfg: home(), cam: { from: [HOME.x - 8.6, HOME.z - 8.6, 1.25], to: [HOME.x - 9.6, HOME.z - 9.6, 1.32] },
      setup(S) {
        raze(S); const o = HOME, G = S.g, B = G.B = town(S, 3, { pid: 2, camp: false }), c = G.c = B.castle[0]; for (const t of ['aerie', 'blacksmith', 'shrine']) S.w.removeB(B[t][0], true);
        for (const b of [B.university[0], B.market[0], ...B.house.filter(h => h.tx < o.x - 8)]) hurt(b, .2 + (b.id % 3) * .12);
        G.rex = [[-3, -13.5], [-3.5, -10], [-13.5, -3], [-10, -3.5]].map(([x, z]) => S.unit('tyrantRider', 1, o.x + x, o.z + z, face(-1, -1))); S.on(G.rex, c);
        G.gun = [[-2.5, -7], [-4.5, -4.5], [-7, -2.5]].map(([x, z]) => S.unit('powderback', 1, o.x + x, o.z + z, face(-1, -1))); S.on(G.gun, c);
        G.foot = S.squad('militia', 1, 18, o.x - 4, o.z - 4, { cols: 9, gap: .9, face: face(-1, -1) }); S.on(G.foot, c); G.def = S.squad('militia', 2, 10, o.x - 8.5, o.z - 8.5, { cols: 5, gap: .9, face: face(1, 1) });
      },
      // the castle holds until the second beat of the shot, then the next blow fells it
      at: [...[...Array(26)].map((_, i) => [-5 + i * .25, S => { S.g.c.hp = S.g.c.max * .16; if (i < 20) for (const u of S.g.rex) u.hp = u.max; }]), [1.27, S => { S.g.c.hp = 1; }]],
    },

    // ============================================================ eight factions, each with a unit of its own
    uEmerald: mini('emerald', 'shadeAgent', 5, 'plains', 96, 7, 40, 38, { gap: .6, zoom: 2.3, up: 1.4, back: 4.5 }),
    uJade: mini('jade', 'jadeCrest', 4, 'plains', 96, 7, 44, 52, { gap: 1, zoom: 2.1 }),
    uFrost: mini('frost', 'frostclaw', 4, 'fjord', 108, 3, 72, 42, { gap: 1, zoom: 2.1 }),
    uSky: mini('sky', 'stormQuetzal', 3, 'dunes', 108, 3, 50, 58, { gap: 1.5, zoom: 1.5, up: 3 }),
    uSapphire: mini('sapphire', 'riverReaper', 3, 'river', 108, 3, 54, 44, { gap: 1.1, zoom: 1.9, color: BLUE }),
    uIvory: mini('ivory', 'siegeWarden', 2, 'dunes', 108, 3, 50, 58, { gap: 1.5, zoom: 1.35, up: 4.6 }),
    uPale: mini('pale', 'boneTyrant', 3, 'plains', 96, 7, 38, 58, { gap: 1.1, zoom: 1.9, up: 1.8 }),
    uIron: mini('iron', 'tyrantRider', 3, 'plains', 96, 7, 44, 52, { gap: 1.1, zoom: 1.9, color: RED, up: 1.8 }),
  };
})();
