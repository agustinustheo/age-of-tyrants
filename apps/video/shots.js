// The shots. Runs in the page, after lib/rig.js. Times are video seconds; the simulation runs at the game's own
// default speed (1.5) unless a shot says otherwise. Every scene is staged with the game's own buildings, units and
// orders (World.exec); nothing here changes how the game draws or plays.
(() => {
  const BEAT = 1.3633 / 2,
    H = 0.4; // one beat of the music; spare time recorded after each shot
  const RED = '#c62f1f',
    BLUE = '#2c5fd0';
  const P = (faction, team, color) => ({
    name: faction,
    faction,
    color: color || rig.FACTIONS[faction].color,
    team,
    ai: null,
  });
  const cfg = (map, size, seed, players) => ({
    map,
    size,
    seed,
    start: 'tyrant',
    popCap: 900,
    players,
  });
  const duel = (map, size, seed, a = 'iron', b = 'sapphire') =>
    cfg(map, size, seed, [P(a, 1, RED), P(b, 2, BLUE)]);
  // an empty world: no starting towns or scouts, everything explored
  const raze = (S) => {
    const w = S.w;
    for (const b of [...w.blds]) S.raze(b);
    for (const u of w.units)
      if (u.owner) {
        u.dead = true;
        w.ents.delete(u.id);
      }
    w.units = w.units.filter((u) => !u.dead);
    for (const p of w.players)
      if (p.id) {
        p.exp.fill(1);
        S.rich(p.id);
      }
    w.ev.length = 0;
  };
  const hurt = (b, k) => {
    b.hp = Math.max(1, b.max * k);
  };
  const face = (dx, dz) => Math.atan2(dx, dz);

  // ---------------------------------------------------------------- the town, as it stands in each age
  const HOME = { map: 'plains', size: 96, seed: 7, x: 48, z: 48 },
    home = () => duel(HOME.map, HOME.size, HOME.seed);
  // [age it appears in, building, x, z from the middle of the town, turned]
  const TOWN = [
    [0, 'tc', -2, -2],
    [0, 'house', -9, 2],
    [0, 'house', -9, 5],
    [0, 'house', -6, 7],
    [0, 'mill', 4, 4],
    [0, 'farm', 7, 2],
    [0, 'farm', 2, 7],
    [0, 'lumber', -21, 8],
    [0, 'mining', 9, -3],
    [0, 'barracks', 4, -9],
    [1, 'house', -12, 4],
    [1, 'house', -9, 9],
    [1, 'house', -5, 10],
    [1, 'farm', 7, 6],
    [1, 'farm', 3, 11],
    [1, 'stable', 9, -8],
    [1, 'range', 4, -14],
    [1, 'aerie', -7, -9],
    [1, 'blacksmith', -5, -5],
    [1, 'market', -12, -2],
    [1, 'tower', 12, 12],
    [1, 'tower', -3, 13],
    [2, 'castle', -14, -14],
    [2, 'siege', 10, -13],
    [2, 'shrine', -15, -7],
    [2, 'university', -8, -15],
    [2, 'house', -13, 12],
    [2, 'house', -10, 13],
    [2, 'house', -15, 1],
    [2, 'farm', 11, 3],
    [2, 'farm', 11, 8],
    [2, 'tower', 16, -16],
    [2, 'tower', -16, 16],
    [2, 'tower', 16, 16],
    [3, 'wonder', -1, -16],
    [3, 'house', -15, 8],
    [3, 'house', -6, 14],
    [3, 'house', 14, -9],
    [3, 'house', 14, -12],
    [3, 'tower', 16, 3],
    [3, 'tower', 5, 16],
    [3, 'tower', -16, -16],
  ];
  const town = (S, age, { o = HOME, pid = 1, walls = age >= 2, camp = true } = {}) => {
    S.clear(o.x - 19, o.z - 19, o.x + 19, o.z + 19);
    const B = {};
    for (const [a, t, x, z, rot] of TOWN)
      if (a <= age && (camp || t !== 'lumber'))
        (B[t] ||= []).push(S.bld(t, pid, o.x + x, o.z + z, true, rot || 0));
    if (walls) {
      // stone walls with two gates, on the sides towards the viewer
      const R = 17,
        gap = (x, z) => (Math.abs(x) <= 1 && z === R) || (Math.abs(z) <= 1 && x === R);
      B.wall = [];
      for (let i = -R; i <= R; i++)
        for (const [x, z] of [
          [i, -R],
          [i, R],
          [-R, i],
          [R, i],
        ])
          if (!gap(x, z) && !S.w.occ[(o.z + z) * S.w.N + o.x + x])
            B.wall.push(S.bld('wall', pid, o.x + x, o.z + z));
      B.gate = [
        S.bld('gate', pid, o.x - 1, o.z + R, true, 0),
        S.bld('gate', pid, o.x + R, o.z - 1, true, 1),
      ];
    }
    return B;
  };
  // what the land around the home town gives: berries, gold, stone and a wood beside the lumber camp
  const land = (S, o = HOME) => {
    S.clear(o.x - 30, o.z + 1, o.x - 19, o.z + 16);
    S.clear(o.x + 18, o.z - 8, o.x + 40, o.z + 22);
    for (const [x, z] of [
      [-5, 2],
      [-4, 3],
      [-5, 4],
      [-3, 4],
      [-4, 1],
    ])
      S.res('berry', o.x + x, o.z + z);
    for (const [x, z] of [
      [12, -5],
      [13, -5],
      [12, -4],
      [13, -3],
      [14, -4],
    ])
      S.res('gold', o.x + x, o.z + z);
    for (const [x, z] of [
      [12, 0],
      [13, 0],
      [13, 1],
    ])
      S.res('stone', o.x + x, o.z + z);
    for (let z = 2; z <= 15; z++)
      for (let x = -30; x <= -24; x++)
        if ((x * 7 + z * 13 + x * z) % 5 !== 0 && !(x === -24 && z > 6 && z < 11))
          S.res('tree', o.x + x, o.z + z);
  };
  // the people of the home town at work
  const people = (S, B, age, o = HOME) => {
    const G = S.g,
      V = (x, z) => S.unit('villager', 1, o.x + x, o.z + z),
      used = new Set(),
      job = (type, n, x, z) => {
        const L = [];
        for (let i = 0; i < n; i++) {
          const r = S.nearest(type, o.x + x, o.z + z, (r) => used.has(r.id));
          if (!r) break;
          used.add(r.id);
          const v = V(x + (i % 3), z + ((i / 3) | 0));
          S.on([v], r);
          L.push(v);
        }
        return L;
      };
    G.farm = B.farm.map((f) => {
      const v = V(f.x - o.x - 2, f.z - o.z);
      S.on([v], f);
      return v;
    });
    G.berry = job('berry', 3, -2, 5);
    G.wood = job('tree', age ? 6 : 4, -22, 11);
    G.gold = job('gold', age ? 4 : 2, 8, -1);
    if (age) G.stone = job('stone', 2, 10, 1);
  };
  const march = (S, L, pts, form = 'line') =>
    pts.forEach((p, i) => S.go(L, HOME.x + p[0], HOME.z + p[1], form, 'move', i > 0));
  const patrol = (S, L, x, z) => S.go(L, HOME.x + x, HOME.z + z, 'line', 'patrol');
  const TOWNCAM = { from: [HOME.x - 1, HOME.z - 1, 0.68], to: [HOME.x - 1, HOME.z - 1, 0.74] };
  const near = (z0, z1, dx = -1, dz = -1) => ({
    from: [HOME.x + dx, HOME.z + dz, z0],
    to: [HOME.x + dx, HOME.z + dz, z1],
  }); // the same town from nearer, while it is small

  // ---------------------------------------------------------------- one faction's own unit, close and side on
  const ROW = {
    2: [
      [2.6, -1],
      [-2.6, 1],
    ],
    3: [
      [3.4, -1.1],
      [0, 1],
      [-3.6, -0.5],
    ],
    4: [
      [3.3, 0.9],
      [1.2, -1.2],
      [-1.2, 1.1],
      [-3.4, -0.9],
    ],
    5: [
      [3.2, 0],
      [1.5, -1.4],
      [0.7, 1.3],
      [-1.5, -0.2],
      [-3.2, 1.1],
    ],
  };
  const mini = (
    faction,
    unit,
    n,
    map,
    size,
    seed,
    x,
    z,
    { color, zoom = 2, gap = 1, up = 1.2, back = 8 } = {},
  ) => ({
    T: 2 * BEAT + H,
    pre: 1.6,
    speed: 1.2,
    cfg: cfg(map, size, seed, [P(faction, 1, color), P('iron', 2, RED)]),
    setup(S) {
      raze(S);
      S.clear(
        x - 16,
        z - 22,
        x + 22,
        z + 16,
        (r) => r.type === 'tree' && r.x - x + (r.z - z) < -back,
      );
      const L = (S.g.L = ROW[n].map(([a, b]) =>
        S.unit(unit, 1, x + (a + b) * gap * 0.707, z + (b - a) * gap * 0.707, face(1, -1)),
      ));
      S.each(L, 40, -40);
      for (const u of L) if (S.U[unit].stealth) u.lastAtk = 1e9; // shown as they are once they have struck, not half hidden
    },
    cam: (t, S) => {
      const [a, b] = S.mid(S.g.L);
      return [a - up * 0.707 + 0.5, b - up * 0.707 - 0.5, zoom];
    },
  });

  window.SHOTS = {
    // ============================================================ Nesting Age
    // A scout rides for home with a pack of wild raptors behind, and the village guard comes out to meet them.
    n1: {
      T: 4 * BEAT + H,
      pre: 3,
      cfg: home(),
      setup(S) {
        const o = HOME,
          q = 0.707,
          at = (S.g.at = (a, b) => [o.x + 10 + (a + b) * q, o.z + 10 + (b - a) * q]); // a: along the ride (screen right), b: towards the viewer
        raze(S);
        const B = town(S, 0);
        land(S);
        S.clear(o.x - 10, o.z + 12, o.x + 24, o.z + 32);
        people(S, B, 0);
        const G = S.g;
        G.scout = [S.unit('flanker', 1, ...at(-9.4, 0), face(1, -1))];
        G.pack = [
          [-12.2, -0.4],
          [-12.9, 0.9],
          [-13.7, -1],
          [-14.4, 0.2],
          [-15, 1.3],
          [-15.6, -0.5],
          [-16.4, 0.7],
          [-17, -1.2],
        ].map(([a, b]) => S.unit('wildRaptor', 0, ...at(a, b), face(1, -1)));
        for (const r of G.pack) r.foe = G.scout[0].id; // they have his scent already
        G.guard = [
          [-1, -1.1],
          [-0.4, 1],
          [0.2, 1.8],
          [-0.9, 2.5],
          [0.4, -1.6],
          [0.1, 3.2],
        ].map(([a, b]) => S.unit('militia', 1, ...at(a, b), face(-1, 1)));
        G.herd = [
          [4.6, -2],
          [5.7, -2.7],
          [6.8, -1.9],
          [7.7, -2.8],
          [8.8, -2.1],
        ].map(([a, b]) => S.unit('proto', 1, ...at(a, b), face(1, -1)));
        G.herder = [S.unit('villager', 1, ...at(3.4, -2.3), face(1, -1))];
        S.each(G.scout, 40, -40);
        G.scout[0].vcap = 1.32;
        S.each([...G.herd, ...G.herder], 4, -4);
      },
      at: [[-1.2, (S) => S.each(S.g.guard, -6, 6, 'amove')]],
      // beside the scout at first, then it lets him go and stays with the fight
      cam: (t, S) => {
        const v = 1.32 * 1.5,
          hold = 1,
          tau = 0.6,
          a =
            -9.4 +
            v * (3 + Math.min(t, hold)) +
            (t > hold ? v * tau * (1 - Math.exp(-(t - hold) / tau)) : 0),
          [x, z] = S.g.at(a, 0);
        return [x - 3.7, z - 1.5, 2.1];
      },
    },
    // The town at the start: a hall, three houses, two fields, and a fourth house going up.
    n2: {
      T: 2 * BEAT + H,
      pre: 22,
      cfg: home(),
      cam: near(1.28, 1.32, 1.4, 1.3),
      setup(S) {
        raze(S);
        const B = town(S, 0);
        land(S);
        people(S, B, 0);
        const o = HOME;
        const herd = [
          [1, 12],
          [2, 13],
          [3, 12],
          [0, 14],
          [2, 15],
        ].map(([x, z]) => S.unit('proto', 1, o.x + x, o.z + z));
        S.g.herd = herd;
        S.g.crew = [
          S.unit('villager', 1, o.x - 11, o.z + 7),
          S.unit('villager', 1, o.x - 10, o.z + 7),
          S.unit('villager', 1, o.x - 10, o.z + 8),
        ];
        patrol(S, [S.unit('flanker', 1, o.x + 12, o.z + 8)], -8, 13);
      },
      at: [
        [
          -6,
          (S) => {
            const b = S.build(S.g.crew, 'house', HOME.x - 12, HOME.z + 4);
            if (b) b.prog = 0.1;
          },
        ],
        [-2.5, (S) => S.go(S.g.herd, HOME.x - 3, HOME.z + 9, 'stagger')],
      ],
    },

    // ============================================================ Feather Age
    // The same town, larger: pens, an aerie, a range, towers. Raptor riders leave and scouts circle.
    f1: {
      T: 2 * BEAT + H,
      pre: 20,
      cfg: home(),
      cam: near(0.9, 0.93, 0.7, 0.7),
      setup(S) {
        raze(S);
        const B = town(S, 1);
        land(S);
        people(S, B, 1);
        const o = HOME,
          G = S.g;
        G.rap = S.squad('flanker', 1, 6, o.x + 12, o.z - 3, {
          cols: 2,
          gap: 1.3,
          face: face(1, 1),
        });
        G.air = [0, 1, 2].map((i) => S.unit('skyback', 1, o.x - 8 + i * 2, o.z - 12 + i));
        patrol(S, G.air, 6, 6);
        G.bow = S.squad('archer', 1, 8, o.x + 3, o.z - 10, { cols: 4, gap: 0.8 });
        patrol(S, G.bow, -2, 9);
      },
      at: [
        [
          -5,
          (S) =>
            march(
              S,
              S.g.rap,
              [
                [22, 6],
                [30, 30],
              ],
              'stagger',
            ),
        ],
      ],
    },
    // Raptor riders at a run, past the people who feed them.
    f2: {
      T: 4 * BEAT + H,
      pre: 3.5,
      cfg: home(),
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g;
        S.clear(
          o.x - 30,
          o.z - 40,
          o.x + 40,
          o.z + 30,
          (r) => r.type === 'tree' && r.x - o.x + (r.z - o.z) < -15,
        );
        G.rap = [
          [0, 0],
          [-1.6, 1.1],
          [-1.1, -1.7],
          [-3.4, 0.3],
          [-2.9, 2.6],
          [-2.6, -2.9],
          [-5, -1.2],
          [-4.9, 1.9],
          [-6.6, 0.4],
        ].map(([a, b]) =>
          S.unit('flanker', 1, o.x - 12 + (a + b) * 0.707, o.z + 8 + (b - a) * 0.707, face(1, -1)),
        );
        S.each(G.rap, 60, -60);
        for (const k of [6, 13, 20, 27]) {
          const f = S.bld('farm', 1, o.x - 12 + k + 2, o.z + 8 - k + 5),
            v = S.unit('villager', 1, f.x - 2, f.z);
          S.on([v], f);
        }
        S.bld('mill', 1, o.x + 5, o.z - 1);
        S.bld('house', 1, o.x - 6, o.z - 6);
        S.bld('house', 1, o.x + 8, o.z - 23);
        for (let i = 0; i < 6; i++) {
          const v = S.unit('villager', 1, o.x - 4 + i * 4, o.z + 3.5 - i * 4 + (i % 2));
          S.go([v], v.x - 14, v.z + 14);
        }
        for (const [x, z] of [
          [4, -10],
          [5.2, -11],
          [6, -9.6],
          [16, -22],
          [17, -21],
        ])
          S.unit('proto', 1, o.x + x, o.z + z);
      },
      cam: (t, S) => {
        const [a, b] = S.mid(S.g.rap);
        return [a + 3.4, b - 1.4, 1.75];
      },
    },
    // Water: a dock, fishing boats, galleys, and crocodile riders coming ashore.
    f3: {
      T: 4 * BEAT + H,
      pre: 8,
      cfg: duel('river', 108, 3),
      cam: { from: [51.5, 58.5, 1.05], to: [53, 57, 1.05] },
      setup(S) {
        raze(S);
        const d = S.shore(1, 47, 57, 6);
        S.bld('dock', 1, d[0], d[1]);
        S.clear(38, 48, 50, 68, (r) => r.type === 'tree' && r.x < 44);
        S.bld('house', 1, 44, 55);
        S.bld('house', 1, 44, 59);
        S.bld('tower', 1, 47, 62);
        S.bld('house', 1, 45, 64);
        for (const [x, z] of [
          [53, 53],
          [54, 60],
          [56, 56],
          [55, 64],
          [53, 67],
        ])
          S.res('fish', x, z);
        const fish = [
          [52, 57],
          [53, 61],
          [54, 65],
        ].map(([x, z]) => S.unit('fishingShip', 1, x, z));
        fish.forEach((f) => S.on([f], S.nearest('fish', f.x, f.z)));
        S.g.gal = [
          [56, 45],
          [57.5, 48.5],
        ].map(([x, z]) => S.unit('galley', 1, x, z, 0));
        S.g.croc = [0, 1, 2, 3, 4].map((i) =>
          S.unit('marshRanger', 1, 61 + (i % 2) * 1.4, 56.5 + i * 1.7, face(-1, 0)),
        );
        for (let i = 0; i < 4; i++)
          S.go([S.unit('villager', 1, 45 + i * 0.8, 61 + i)], 47 + i * 0.5, 53 + i);
      },
      at: [
        [-3.1, (S) => S.each(S.g.croc, -17, 0)],
        [-2, (S) => S.each(S.g.gal, 0, 34)],
      ],
    },
    // Flyers cross what stops everyone else: water, forest, and a watch tower's arrows.
    f4: {
      T: 4 * BEAT + H,
      pre: 7.2,
      cfg: duel('river', 108, 3),
      setup(S) {
        raze(S);
        S.g.air = [
          [0, 0],
          [-2.6, 2.3],
          [-2.6, -2.3],
          [-5.2, 4.6],
          [-5.2, -4.6],
          [-5.6, 0],
          [-8, 2.4],
        ].map(([a, b]) =>
          S.unit('skyback', 1, 40 + (a + b) * 0.707, 62 + (b - a) * 0.707, face(1, -1)),
        );
        S.stance(S.g.air, 'passive');
        S.each(S.g.air, 60, -60);
        S.clear(60, 36, 70, 48);
        S.bld('tower', 2, 64, 41);
        S.bld('tower', 2, 68, 44);
        S.bld('house', 2, 66, 46);
        S.squad('archer', 2, 8, 64.5, 44.5, { cols: 4, gap: 1, face: face(-1, 1) });
      },
      cam: (t, S) => {
        const [a, b] = S.follow(S.g.air);
        return [a - 2.3, b - 4.6, 1.3];
      },
    },

    // ============================================================ Fang Age
    // Stone walls, a castle, siege pens. The Royal Guard and the spears set out from before the gates: nobody is in a
    // gateway while the shot runs.
    g1: {
      T: 2 * BEAT + H,
      pre: 20,
      cfg: home(),
      cam: TOWNCAM,
      setup(S) {
        raze(S);
        const B = town(S, 2);
        land(S);
        const o = HOME,
          G = S.g;
        S.clear(o.x - 8, o.z + 19, o.x + 20, o.z + 36);
        people(S, B, 1);
        G.guard = [0, 1, 2, 3].flatMap((i) =>
          [-0.8, 0.9].map((z) =>
            S.unit('royalGuard', 1, o.x + 20.2 + i * 1.8, o.z + z, face(1, 0)),
          ),
        );
        G.air = [0, 1, 2].map((i) => S.unit('skylancer', 1, o.x - 8 + i * 2, o.z - 12 + i));
        patrol(S, G.air, 8, 8);
        G.pike = S.squad('spearman', 1, 12, o.x, o.z + 21, { cols: 4, gap: 0.8, face: face(0, 1) });
        G.sham = [S.unit('shaman', 1, o.x - 13, o.z - 4), S.unit('shaman', 1, o.x - 12, o.z - 3)];
        patrol(S, G.sham, -6, 0);
      },
      at: [
        [
          -0.6,
          (S) => {
            S.each(S.g.guard, 14, -6);
            S.each(S.g.pike, 14, 6);
          },
        ],
      ],
    },
    // Allosaurus lancers meet a line of spears.
    g2: {
      T: 4 * BEAT + H,
      pre: 3,
      cfg: home(),
      cam: { from: [HOME.x - 1.2, HOME.z + 1.2, 1.35], to: [HOME.x + 0.6, HOME.z - 0.6, 1.45] },
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          q = 0.707,
          at = (a, b) => [o.x + (a + b) * q, o.z + (b - a) * q]; // a: along the charge (screen right), b: across it (screen down)
        S.clear(
          o.x - 26,
          o.z - 26,
          o.x + 26,
          o.z + 26,
          (r) =>
            r.type === 'tree' &&
            Math.abs(r.x - r.z) % 7 < 2 &&
            Math.abs(r.x + r.z - o.x - o.z) > 14,
        );
        G.red = [
          [0, 0],
          [-1.8, -2.2],
          [-1.4, 2.4],
          [-3.6, -4.6],
          [-3.2, 0.2],
          [-3.9, 4.7],
          [-5.6, -2.4],
          [-5.9, 2.6],
          [-7.4, -5.2],
          [-7.8, 0.4],
          [-7.6, 5.6],
          [-9.8, -2.6],
        ].map(([a, b]) => S.unit('royalGuard', 1, ...at(a - 7.6, b), face(1, -1)));
        G.blue = [];
        for (let i = 0; i < 22; i++)
          G.blue.push(
            S.unit(
              'spearman',
              2,
              ...at(2.2 + (i % 2) * 1.1 + ((i * 7) % 5) * 0.12, (i - 10.5) * 0.62),
              face(-1, 1),
            ),
          );
        G.bow = [];
        for (let i = 0; i < 12; i++)
          G.bow.push(
            S.unit('archer', 2, ...at(5.4 + (i % 2) * 0.9, (i - 5.5) * 1.05), face(-1, 1)),
          );
        S.stance(G.bow, 'stand');
        S.each(G.red, 40, -40, 'amove');
      },
    },
    // Triceratops at the gate, stone throwers behind them. Two rams, one to each side of the gateway, so neither stands in the wall.
    g3: {
      T: 4 * BEAT + H,
      pre: 13.35,
      cfg: home(),
      cam: { from: [HOME.x + 21.8, HOME.z + 2.8, 1.45], to: [HOME.x + 21, HOME.z + 2, 1.5] },
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          B = town(S, 2, { pid: 2, camp: false });
        G.gate = B.gate[1];
        S.clear(o.x + 18, o.z - 16, o.x + 38, o.z + 18);
        G.ram = [-0.35, 1.35].map((z) => S.unit('breacher', 1, o.x + 19.2, o.z + z, face(-1, 0)));
        S.on(G.ram, G.gate);
        G.rock = S.squad('spinethrower', 1, 3, o.x + 25.5, o.z + 6.5, {
          cols: 3,
          gap: 2.4,
          face: face(-1, 0),
        });
        S.on(
          G.rock,
          B.tower.find((t) => t.tx === o.x + 16 && t.tz === o.z + 3) ||
            B.wall.find((b) => b.tx === o.x + 17 && b.tz === o.z + 4),
        );
        G.foot = S.squad('militia', 1, 24, o.x + 22.6, o.z + 0.5, {
          cols: 4,
          gap: 0.85,
          face: face(-1, 0),
        });
        S.stance(G.foot, 'stand');
        G.def = S.squad('archer', 2, 10, o.x + 13, o.z + 1, {
          cols: 2,
          gap: 0.9,
          face: face(1, 0),
        });
        S.stance(G.def, 'stand');
        hurt(G.gate, 0.5);
        for (const b of B.wall)
          if (b.tx === o.x + 17 && b.tz > o.z + 2 && b.tz < o.z + 8) hurt(b, 0.12);
      },
      // the gate holds until the second beat of the shot, then the next blow fells it and the foot go in
      at: [
        ...[...Array(60)].map((_, i) => [
          -13.35 + i * 0.25,
          (S) => {
            S.g.gate.hp = Math.max(S.g.gate.hp, S.g.gate.max * 0.2);
          },
        ]),
        [
          1.3,
          (S) => {
            S.g.gate.hp = 1;
          },
        ],
        ...[...Array(110)].map((_, i) => [
          -2.7 + i * 0.05,
          (S) => {
            const g = S.g.gate,
              h = S.w.blds.includes(g) ? g.hp : 0;
            if (S.g.hp0 !== undefined && h < S.g.hp0 - 1)
              (S.note.blows ||= []).push(+(-2.7 + i * 0.05).toFixed(2));
            S.g.hp0 = h;
            if (!h && !S.g.in) {
              S.g.in = 1;
              S.note.gate = +(-2.7 + i * 0.05).toFixed(2);
              S.go(S.g.foot, HOME.x + 10, HOME.z + 0.5, 'stagger');
            }
          },
        ]),
      ],
    },
    // The sea: galleys, fire ships and plesiosaur riders.
    g4: {
      T: 4 * BEAT + H,
      pre: 3,
      cfg: duel('isles', 108, 3),
      cam: { from: [28.8, 46.2, 1], to: [30, 45, 1] },
      setup(S) {
        raze(S);
        const G = S.g,
          f = face(1, -1),
          b = face(-1, 1),
          q = 0.707,
          at = (a, c) => [29.5 + (a + c) * q, 45.5 + (c - a) * q],
          put = (type, pid, L, dir) =>
            L.map(([a, c]) => {
              const [x, z] = at(a, c);
              if (S.ter(x, z) !== 4) rig.log('g4: not deep water', type, a, c);
              return S.unit(type, pid, x, z, dir);
            });
        G.red = put(
          'galley',
          1,
          [
            [-11, -7.5],
            [-12, -2.5],
            [-11, 2.5],
            [-12, 7.5],
          ],
          f,
        );
        G.fire = put(
          'fireShip',
          1,
          [
            [-8, -5],
            [-8, 0],
            [-8, 5],
          ],
          f,
        );
        G.tide = put(
          'tideRider',
          1,
          [
            [-5.5, -8],
            [-6.5, -3.2],
            [-5.5, 2.4],
            [-6.5, 7.4],
            [-9.5, -10.5],
          ],
          f,
        );
        G.blue = put(
          'galley',
          2,
          [
            [11, -8],
            [12, -3.6],
            [11, 0.8],
            [12, 5.2],
            [11, 9.6],
          ],
          b,
        );
        G.bfire = put(
          'fireShip',
          2,
          [
            [8, -5.6],
            [8, 3],
          ],
          b,
        );
        S.each([...G.red, ...G.fire], 30, -30, 'amove');
        S.each(G.tide, 30, -30, 'amove');
        S.each([...G.blue, ...G.bfire], -30, 30, 'amove');
      },
    },

    // ============================================================ Tyrant Age
    // The finished city, with its Wonder. The host gathers before the gates.
    t1: {
      T: 2 * BEAT + H,
      pre: 20,
      cfg: home(),
      cam: TOWNCAM,
      // everyone on foot is outside the walls already and walks away from them: nobody is in a gateway while the shot runs
      setup(S) {
        raze(S);
        const B = town(S, 3);
        land(S);
        const o = HOME,
          G = S.g;
        S.clear(o.x - 8, o.z + 19, o.x + 20, o.z + 36);
        people(S, B, 1);
        G.rex = [
          [20.6, 0.6],
          [23.4, -1.6],
          [22.8, 2.9],
          [26, 0.4],
        ].map(([x, z]) => S.unit('tyrantRider', 1, o.x + x, o.z + z, face(1, 0)));
        G.gun = [-4, -1.2, 1.6].map((x) =>
          S.unit('powderback', 1, o.x + x, o.z + 22.6, face(1, 0)),
        );
        G.air = S.squad('skybomber', 1, 4, o.x - 10, o.z - 14, {
          cols: 2,
          gap: 3,
          face: face(1, 1),
        });
        G.foot = S.squad('militia', 1, 20, o.x + 21.8, o.z + 7.6, {
          cols: 5,
          gap: 0.85,
          face: face(1, 0),
        });
        G.bow = S.squad('archer', 1, 15, o.x + 8, o.z + 22.6, {
          cols: 5,
          gap: 0.85,
          face: face(1, 0),
        });
      },
      at: [
        [
          -0.6,
          (S) => {
            S.each(S.g.rex, 14, -6);
            S.each(S.g.gun, 14, 6);
            S.each(S.g.foot, 14, -6);
            S.each(S.g.bow, 14, 6);
          },
        ],
        [-2.5, (S) => march(S, S.g.air, [[30, 30]], 'stagger')],
      ],
    },
    // The size of them: people, raptors, Allosaurus, Tyrannosaurus and a Brachiosaurus, walking together.
    t2: {
      T: 4 * BEAT + H,
      pre: 3,
      cfg: cfg(HOME.map, HOME.size, HOME.seed, [
        P('iron', 1, RED),
        P('sapphire', 2, BLUE),
        P('ivory', 1),
      ]),
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          f = face(1, -1),
          q = 0.707,
          put = (type, pid, L) =>
            L.map(([a, b]) => S.unit(type, pid, o.x - 12 + (a + b) * q, o.z + 8 + (b - a) * q, f)); // a: the way they walk (screen right), b: towards the viewer
        S.clear(
          o.x - 34,
          o.z - 44,
          o.x + 44,
          o.z + 34,
          (r) => r.type === 'tree' && Math.abs(r.x - o.x + r.z - o.z + 4) > 17,
        );
        G.rex = put('tyrantRider', 1, [
          [1, 0],
          [-6, 1.2],
        ]);
        G.war = put('siegeWarden', 3, [[-2.5, -4]]);
        G.guard = put('royalGuard', 1, [
          [6.5, 2],
          [-10.5, 3],
        ]);
        G.rap = put('flanker', 1, [
          [8.2, 3.4],
          [4.6, 4.2],
        ]);
        G.foot = put(
          'militia',
          1,
          [...Array(22)].map((_, i) => [3.2 - (i >> 1) * 1.15 + (i % 2) * 0.5, 5.4 + (i % 2) * 1]),
        );
        G.all = [...G.rex, ...G.war, ...G.guard, ...G.rap, ...G.foot];
        S.each(G.all, 60, -60);
      },
      cam: (t, S) => {
        const [a, b] = S.mid(S.g.rex);
        return [a - 1.9, b - 7.5, 1.3];
      },
    },
    // The siege, wide. Cannon beasts fire from where they stand, well back from the stone; rams open the east gate and
    // the foot go in through the gap; archers trade arrows over the south wall; flyers cross it.
    t3: {
      T: 4 * BEAT + H,
      pre: 13.5,
      cfg: home(),
      cam: { from: [HOME.x + 10.6, HOME.z + 4.6, 0.84], to: [HOME.x + 9.4, HOME.z + 3.4, 0.9] },
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          B = (G.B = town(S, 3, { pid: 2, camp: false })),
          tw = (x, z) => B.tower.find((b) => b.tx === o.x + x && b.tz === o.z + z),
          wl = (x, z) => B.wall.find((b) => b.tx === o.x + x && b.tz === o.z + z);
        S.clear(o.x + 18, o.z - 14, o.x + 42, o.z + 42);
        S.clear(o.x - 14, o.z + 18, o.x + 42, o.z + 42);
        G.gate = B.gate[1];
        // [cannon beast, what it fires at, the second it fires]: every target is in reach from where the beast stands
        G.gun = [
          [25.5, 6, tw(16, 3), 0.2],
          [25.5, 9.5, wl(17, 9), 1.5],
          [25.5, 13, wl(17, 13), 2.25],
          [5, 25.5, tw(5, 16), 0.85],
          [8.5, 25.5, wl(8, 17), 1.9],
          [12, 25.5, wl(12, 17), 1.15],
        ].map(([x, z, b, t]) => {
          const u = S.unit('powderback', 1, o.x + x, o.z + z, x > z ? face(-1, 0) : face(0, -1));
          u.aim = b;
          u.fire = t;
          u.home = [u.x, u.z];
          return u;
        });
        S.stance(G.gun, 'passive');
        G.ram = [-0.35, 1.35].map((z) => S.unit('breacher', 1, o.x + 19.2, o.z + z, face(-1, 0)));
        G.ram2 = [-0.35, 1.35].map((x) => S.unit('breacher', 1, o.x + x, o.z + 24.4, face(0, -1)));
        G.foot = S.squad('militia', 1, 24, o.x + 23, o.z + 0.5, {
          cols: 4,
          gap: 0.85,
          face: face(-1, 0),
        });
        S.stance(G.foot, 'stand');
        G.foot2 = S.squad('militia', 1, 20, o.x + 0.5, o.z + 27.5, {
          cols: 5,
          gap: 0.85,
          face: face(0, -1),
        });
        G.rex = [-3, 0.5, 4].map((z) => S.unit('tyrantRider', 1, o.x + 34.5, o.z + z, face(-1, 0)));
        G.bow = S.squad('archer', 1, 24, o.x + 10.5, o.z + 20.3, {
          cols: 12,
          gap: 0.8,
          face: face(0, -1),
        });
        S.stance(G.bow, 'stand');
        G.def = [
          ...S.squad('archer', 2, 12, o.x + 10.5, o.z + 16.3, {
            cols: 12,
            gap: 0.8,
            face: face(0, 1),
          }),
          ...S.squad('archer', 2, 10, o.x + 13.6, o.z + 0.5, {
            cols: 2,
            gap: 0.9,
            face: face(1, 0),
          }),
        ];
        S.stance(G.def, 'stand');
        G.pike = S.squad('spearman', 2, 12, o.x + 11, o.z + 0.5, {
          cols: 2,
          gap: 0.9,
          face: face(1, 0),
        });
        S.stance(G.pike, 'stand');
        // flyers, each with a building of its own: [building, the second its keg lands]
        const V = 2.3 * 1.414;
        G.air = [
          [tw(12, 12), 0.7],
          [B.mill[0], 1.55],
          [tw(-3, 13), 2.3],
          [B.stable[0], 1.1],
          [B.house.find((h) => h.tx === o.x + 14 && h.tz === o.z - 9), 2],
        ].map(([b, t]) => {
          const d = ((4 + t) * V) / 2 + b.r * 0.7,
            u = S.unit('skybomber', 1, b.x + d, b.z + d, face(-1, -1));
          u.aim = b;
          return u;
        });
        S.stance(G.air, 'passive');
        hurt(G.gate, 0.5);
        for (const b of [...B.tower, ...B.house, B.mill[0], B.stable[0]])
          if (b.tx + b.tz > o.x + o.z + 6) hurt(b, 0.35 + (b.id % 4) * 0.1);
      },
      at: [
        [-8.5, (S) => S.on(S.g.ram, S.g.gate)],
        [
          -4,
          (S) => {
            for (const u of S.g.air) S.on([u], u.aim);
          },
        ],
        [
          -4.6,
          (S) => {
            S.on(S.g.ram2, S.g.B.gate[0]);
            S.each(S.g.foot2, 0, -5.2);
          },
        ],
        [-1, (S) => S.each(S.g.rex, -8, 0)],
        ...[0.2, 0.85, 1.15, 1.5, 1.9, 2.25].map((t) => [
          t - 0.05,
          (S) => {
            for (const u of S.g.gun) if (u.fire === t) S.on([u], u.aim);
          },
        ]),
        // the gate holds until the second beat of the shot
        ...[...Array(41)].map((_, i) => [
          -9 + i * 0.25,
          (S) => {
            S.g.gate.hp = Math.max(S.g.gate.hp, S.g.gate.max * 0.2);
          },
        ]),
        [
          1.3,
          (S) => {
            S.g.gate.hp = 1;
          },
        ],
        ...[1.3, 1.35, 1.4, 1.45, 1.5, 1.6, 1.7, 1.8, 2, 2.2].map((t) => [
          t,
          (S) => {
            if (!S.w.blds.includes(S.g.gate) && !S.g.in) {
              S.g.in = 1;
              S.note.gate = t;
              S.go(S.g.foot, HOME.x + 9, HOME.z + 0.5, 'stagger');
            }
          },
        ]),
        ...[...Array(110)].map((_, i) => [
          -2.7 + i * 0.05,
          (S) => {
            const g = S.g.gate,
              h = S.w.blds.includes(g) ? g.hp : 0;
            if (S.g.hp0 !== undefined && h < S.g.hp0 - 1)
              (S.note.blows ||= []).push(+(-2.7 + i * 0.05).toFixed(2));
            S.g.hp0 = h;
          },
        ]),
        [
          2.7,
          (S) => {
            S.note.gunsMoved = +Math.max(
              ...S.g.gun.map((u) => Math.hypot(u.x - u.home[0], u.z - u.home[1])),
            ).toFixed(2);
          },
        ],
      ],
    },
    // Powder from the sky: each flyer has a building of its own.
    t4: {
      T: 4 * BEAT + H,
      pre: 3,
      cfg: home(),
      cam: { from: [HOME.x + 3.6, HOME.z - 2.9, 1.2], to: [HOME.x + 2.2, HOME.z - 4.3, 1.2] },
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          B = (G.B = town(S, 3, { pid: 2, camp: false })),
          V = 2.3 * 1.414,
          up = face(-1, -1);
        // [building, how much of it is left, the second its keg lands]
        G.air = [
          [B.mining[0], 0.03, 0.45],
          [B.tc[0], 0.5, 0.95],
          [B.barracks[0], 0.035, 1.45],
          [B.siege[0], 0.04, 1.95],
          [B.market[0], 0.05, 2.5],
        ].map(([b, k, t]) => {
          hurt(b, k);
          const d = ((3 + t) * V) / 2 + b.r * 0.7,
            u = S.unit('skybomber', 1, b.x + d, b.z + d, up);
          S.on([u], b);
          return u;
        });
        G.def = S.squad('archer', 2, 10, o.x + 3, o.z - 4, { cols: 5, gap: 1, face: face(1, 1) });
        for (const b of [B.stable[0], B.range[0]]) hurt(b, 0.4);
      },
    },
    // Cannon galleons open a harbour fort from the water.
    t5: {
      T: 2 * BEAT + H,
      pre: 4,
      cfg: duel('isles', 108, 3),
      cam: { from: [46.2, 49.8, 1.2], to: [45.7, 50.3, 1.2] },
      setup(S) {
        raze(S);
        const G = S.g,
          at = (u, v) => [(u + v) / 2, (v - u) / 2];
        S.clear(44, 43, 62, 62);
        G.fort = [
          S.bld('castle', 2, 50, 48),
          S.bld('tower', 2, 48, 46),
          S.bld('tower', 2, 48, 54),
          S.bld('house', 2, 55, 46),
          S.bld('house', 2, 55, 52),
          S.bld('barracks', 2, 54, 55),
        ];
        const d = S.shore(2, 45, 57, 5, 0);
        if (d) G.fort.push(S.bld('dock', 2, d[0], d[1]));
        const sea = (type, L, dir) =>
          L.map(([u, v]) => {
            const [x, z] = at(u, v);
            if (S.ter(x, z) !== 4) rig.log('t5: not deep water', type, u, v);
            return S.unit(type, 1, x, z, dir ?? face(52 - x, 50 - z));
          });
        G.ship = sea('cannonGalleon', [
          [-13, 96],
          [-5, 88],
          [4, 86],
        ]);
        S.stance(G.ship, 'passive');
        G.gal = sea(
          'galley',
          [
            [-27, 95],
            [-25.5, 100.5],
          ],
          face(1, -1),
        );
        S.each(G.gal, 5, -5, 'amove');
        hurt(G.fort[0], 0.5);
        G.fort[1].hp = 150;
        hurt(G.fort[3], 0.4);
      },
      at: [
        [0.08, (S) => S.on([S.g.ship[0]], S.g.fort[0])],
        [0.5, (S) => S.on([S.g.ship[2]], S.g.fort[1])],
        [0.92, (S) => S.on([S.g.ship[1]], S.g.fort[0])],
      ],
    },
    // The castle comes down.
    t6: {
      T: 6 * BEAT + 0.8,
      pre: 5,
      cfg: home(),
      cam: { from: [HOME.x - 8.4, HOME.z - 8.4, 1.25], to: [HOME.x - 9.8, HOME.z - 9.8, 1.34] },
      setup(S) {
        raze(S);
        const o = HOME,
          G = S.g,
          B = (G.B = town(S, 3, { pid: 2, camp: false })),
          c = (G.c = B.castle[0]);
        for (const t of ['aerie', 'blacksmith', 'shrine']) S.raze(B[t][0]);
        for (const b of [B.university[0], B.market[0], ...B.house.filter((h) => h.tx < o.x - 8)])
          hurt(b, 0.2 + (b.id % 3) * 0.12);
        G.rex = [
          [-3, -13.5],
          [-3.5, -10],
          [-13.5, -3],
          [-10, -3.5],
        ].map(([x, z]) => S.unit('tyrantRider', 1, o.x + x, o.z + z, face(-1, -1)));
        S.on(G.rex, c);
        G.gun = [
          [-2.5, -7],
          [-4.5, -4.5],
          [-7, -2.5],
        ].map(([x, z]) => S.unit('powderback', 1, o.x + x, o.z + z, face(-1, -1)));
        S.on(G.gun, c);
        G.foot = S.squad('militia', 1, 18, o.x - 4, o.z - 4, {
          cols: 9,
          gap: 0.9,
          face: face(-1, -1),
        });
        S.on(G.foot, c);
        G.def = S.squad('militia', 2, 10, o.x - 8.5, o.z - 8.5, {
          cols: 5,
          gap: 0.9,
          face: face(1, 1),
        });
      },
      // the castle holds until the fourth beat of the shot, then the next blow fells it; the beasts are told to leave it at
      // that, so none of them walks on into the next building
      at: [
        ...[...Array(31)].map((_, i) => [
          -5 + i * 0.25,
          (S) => {
            S.g.c.hp = S.g.c.max * 0.16;
            for (const u of S.g.rex) u.hp = u.max;
          },
        ]),
        [2.5, (S) => S.stance([...S.g.rex, ...S.g.gun], 'passive')],
        [
          2.6,
          (S) => {
            S.g.c.hp = 1;
          },
        ],
        ...[2.62, 2.66, 2.7, 2.74, 2.8, 2.9, 3, 3.2].map((t) => [
          t,
          (S) => {
            if (!S.w.blds.includes(S.g.c)) S.note.fell ??= t;
          },
        ]),
      ],
    },

    // ============================================================ eight factions, each with a unit of its own
    uEmerald: mini('emerald', 'shadeAgent', 5, 'plains', 96, 7, 40, 38, {
      gap: 0.62,
      zoom: 3.3,
      up: 1.9,
      back: 4.5,
    }),
    uJade: mini('jade', 'jadeCrest', 4, 'plains', 96, 7, 44, 52, { gap: 0.9, zoom: 2.6, up: 1 }),
    uFrost: mini('frost', 'frostclaw', 4, 'fjord', 108, 3, 72, 42, { gap: 1, zoom: 2.1 }),
    uSky: mini('sky', 'stormQuetzal', 3, 'dunes', 108, 3, 50, 58, { gap: 1.5, zoom: 1.5, up: 3 }),
    uSapphire: mini('sapphire', 'riverReaper', 3, 'river', 108, 3, 54, 44, {
      gap: 1.1,
      zoom: 1.9,
      color: BLUE,
    }),
    uIvory: mini('ivory', 'siegeWarden', 2, 'dunes', 108, 3, 50, 58, {
      gap: 1.5,
      zoom: 1.35,
      up: 4.6,
    }),
    uPale: mini('pale', 'boneTyrant', 3, 'plains', 96, 7, 38, 58, { gap: 1.1, zoom: 1.9, up: 1.8 }),
    uIron: mini('iron', 'tyrantRider', 3, 'plains', 96, 7, 44, 52, {
      gap: 1.1,
      zoom: 1.9,
      color: RED,
      up: 1.8,
    }),
  };
})();
