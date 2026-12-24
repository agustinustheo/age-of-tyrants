// Runs inside the built game's own page. capture.mjs injects it; nothing in the game is changed.
// It reaches the game through window.game: begin() makes the World and the View of a shot. The game's own frame
// loop never runs (capture.mjs holds it back), so the rig steps both a fixed amount per video frame, reads every
// frame back from WebGL and posts it to capture.mjs. Rendering speed does not matter.
(() => {
  const R = (window.rig = { log: (...a) => console.log('[rig]', ...a) });
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  R.ease = {
    lin: (k) => k,
    io: (k) => k * k * (3 - 2 * k),
    out: (k) => 1 - (1 - k) ** 2,
    in: (k) => k * k,
  };

  // data: DT, UNITS, BUILDINGS and FACTIONS of @tyrants/sim, which the built page keeps to itself
  R.init = ({ sink, data }) => {
    if (!window.game?.begin) throw new Error('this page has no window.game');
    Object.assign(R, data, { game: window.game, sink });
    const gl = document.createElement('canvas').getContext('webgl2'),
      x = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown',
      max: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    };
  };
  // A new battle, as the game begins one, seen by player 1 without the fog of war.
  const begin = (cfg, seed, w, h) => {
    window.__seed(seed);
    const world = (R.w = R.game.begin(cfg)),
      v = (R.v = R.game.v);
    R.gl = v.r.getContext();
    v.reveal = true;
    v.resize(w, h);
    v.start(world, 1);
    v.shake = 0;
    world.ev.length = 0;
    return world;
  };

  // What a shot's setup and timed actions get to work with. Orders go through World.exec, as a player's do.
  const context = (w) => {
    const S = {
      w,
      v: R.v,
      U: R.UNITS,
      B: R.BUILDINGS,
      note: {},
      g: {},
      // takes a building away as its owner's order to demolish it does, without the rubble
      raze(b) {
        S.exec(b.owner, ['destroy', [b.id]]);
        w.ev.length = 0;
      },
      unit(type, owner, x, z, dir) {
        const u = w.addUnit(type, owner, x, z);
        if (dir !== undefined) u.dir = dir;
        return u;
      },
      // n units in ranks around (x, z); "face" is the way they look, "gap" the space between them
      squad(
        type,
        owner,
        n,
        x,
        z,
        { cols = Math.ceil(Math.sqrt(n * 2)), gap = 0.9, face = 0 } = {},
      ) {
        const L = [],
          fx = Math.sin(face),
          fz = Math.cos(face),
          rows = Math.ceil(n / cols);
        for (let i = 0; i < n; i++) {
          const a = ((i % cols) - (cols - 1) / 2) * gap,
            b = (((i / cols) | 0) - (rows - 1) / 2) * gap;
          L.push(S.unit(type, owner, x + a * fz - b * fx, z - a * fx - b * fz, face));
        }
        return L;
      },
      bld(type, owner, tx, tz, done = true, rot = 0) {
        return w.addBuilding(type, owner, tx, tz, done, rot);
      },
      // clears trees, stones, animals and units from a rectangle
      clear(x0, z0, x1, z1, keep = () => false) {
        for (const r of [...w.ress])
          if (r.x > x0 && r.x < x1 && r.z > z0 && r.z < z1 && !keep(r)) w.removeRes(r);
        for (const u of w.units)
          if (u.x > x0 && u.x < x1 && u.z > z0 && u.z < z1 && !keep(u)) {
            u.dead = true;
            w.ents.delete(u.id);
          }
        w.units = w.units.filter((u) => !u.dead);
        w.ev.length = 0;
      },
      rich(pid, n = 99999) {
        Object.assign(w.players[pid].res, { f: n, w: n, g: n, s: n });
      },
      ids: (L) => L.map((u) => u.id),
      exec(pid, cmd) {
        const r = w.exec(pid, cmd);
        if (typeof r === 'string' && cmd[0] !== 'smart') R.log('order refused:', cmd[0], r);
        return r;
      }, // smart answers with what the units will do
      // the same orders the mouse gives: go, go and fight on the way, work on or attack a target
      go(L, x, z, form = 'line', kind = 'move', queue = false) {
        if (L.length) S.exec(L[0].owner, ['move', S.ids(L), x, z, kind, form, queue]);
      },
      charge(L, x, z, form = 'line') {
        S.go(L, x, z, form, 'amove');
      },
      // everyone keeps the place they were set down in and walks the same way, at the pace of the slowest
      each(L, dx, dz, kind = 'move') {
        const sp = Math.min(...L.map((u) => w.S(u).speed));
        for (const u of L) {
          S.exec(u.owner, ['move', [u.id], u.x + dx, u.z + dz, kind, 'line', false]);
          u.vcap = sp;
        }
      },
      on(L, target, queue = false) {
        if (L.length && target)
          S.exec(L[0].owner, [
            'smart',
            S.ids(L),
            target.x,
            target.z,
            target.id,
            'line',
            queue,
            false,
          ]);
      },
      build(L, type, tx, tz, rot = 0) {
        const n = w.blds.length;
        S.exec(L[0].owner, ['place', type, rot, [tx, tz], S.ids(L), false]);
        return w.blds.length > n ? w.blds[w.blds.length - 1] : null;
      },
      stance(L, k) {
        if (L.length) S.exec(L[0].owner, ['stance', S.ids(L), k]);
      },
      nearest(type, x, z, skip = () => false) {
        let b = null,
          d = 1e9;
        for (const r of w.ress) {
          if (r.type !== type || skip(r)) continue;
          const q = (r.x - x) ** 2 + (r.z - z) ** 2;
          if (q < d) {
            d = q;
            b = r;
          }
        }
        return b;
      },
      ter: (x, z) => w.map.ter[(z | 0) * w.N + (x | 0)],
      res(type, tx, tz, amt = { tree: 100, berry: 125, gold: 800, stone: 350, fish: 250 }[type]) {
        return w.occ[tz * w.N + tx] ? null : w.addRes(type, tx, tz, amt);
      },
      // the middle of the units of a group that are still alive
      mid(L) {
        let x = 0,
          z = 0,
          n = 0;
        for (const u of L)
          if (!u.dead) {
            x += u.px + (u.x - u.px) * S.alpha;
            z += u.pz + (u.z - u.pz) * S.alpha;
            n++;
          }
        return n ? [x / n, z / n] : [0, 0];
      },
      // the same middle for a camera to follow: when one of the group falls, the camera does not jump, it drifts to the new middle
      follow(L) {
        const F = (S.fol ||= { off: [0, 0], n: -1 }),
          n = L.filter((u) => !u.dead).length,
          c = S.mid(L);
        if (F.last && n !== F.n) {
          const q = F.prev || F.last;
          F.off = [2 * F.last[0] - q[0] - c[0], 2 * F.last[1] - q[1] - c[1]];
        }
        F.n = n;
        F.off = [F.off[0] * 0.985, F.off[1] * 0.985];
        F.prev = F.last;
        return (F.last = [c[0] + F.off[0], c[1] + F.off[1]]);
      },
      // the nearest place a dock may stand
      shore(pid, x, z, r = 8, rot = 0) {
        let b = null,
          d = 1e9;
        for (let tz = z - r; tz <= z + r; tz++)
          for (let tx = x - r; tx <= x + r; tx++) {
            const q = (tx - x) ** 2 + (tz - z) ** 2;
            if (q < d && w.canPlace('dock', tx, tz, rot, pid)) {
              d = q;
              b = [tx, tz];
            }
          }
        return b;
      },
    };
    return S;
  };

  // The sounds the game would play for what the simulation just did (apps/web/src/game/news.ts), noted with their frame.
  const sound = (e, f, out) => {
    const v = R.v,
      U = R.UNITS;
    if (e.x === undefined || !v.corners || !v.inView(e.x, e.z, 2)) return;
    const pan = +((v.screen(e.x, 0, e.z)[0] / v.w) * 1.6 - 0.8).toFixed(2),
      put = (k, x = 1) => out.push([f, k, pan, x]);
    if (e.t === 'clash') put(e.b ? 'thud' : 'clash');
    else if (e.t === 'shot')
      put(e.kind === 'cannon' ? 'cannon' : e.kind === 'fire' ? 'splash' : 'arrow');
    else if (e.t === 'boom') put('boom');
    else if (e.t === 'work')
      put({ tree: 'tree', gold: 'gold', stone: 'stone', build: 'build' }[e.k] || 'farm');
    else if (e.t === 'die') {
      const D = U[e.type];
      if (D.cat === 'ship') put('ruin', 0.7);
      else if (D.r > 0.9) put('fall');
      else if (D.domain === 'air') put('ptero', 1.5);
      else if (D.cat === 'animal') put('raptor', 1.6);
      else put('die');
    } else if (e.t === 'ruin') put('ruin');
    else if (e.t === 'built' && e.p === 1 && !R.BUILDINGS[e.type].wall && e.type !== 'farm')
      put('built');
  };

  // t is below zero in the time before the shot; a camera written as a function gets it as it is
  const camAt = (cam, t, T, S) => {
    if (typeof cam === 'function') return cam(t, S);
    const k = R.ease[cam.ease || 'lin'](clamp(t / (cam.T || T))),
      a = cam.from,
      b = cam.to || cam.from;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] * (b[2] / a[2]) ** k];
  };

  const post = async (buf) => {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(R.sink + '/frame', { method: 'POST', body: buf });
        if (!r.ok) throw new Error('sink ' + r.status);
        return;
      } catch (e) {
        if (i > 2) throw e;
        await new Promise((y) => setTimeout(y, 200));
      }
    }
  };

  // Plays one shot. only: frame numbers to post (for stills); otherwise every frame is posted.
  R.run = async (name, { only = null, scale = null } = {}) => {
    const shot = window.SHOTS[name];
    if (!shot) throw new Error('no shot ' + name);
    const fps = 60,
      W = 1920,
      H = 1080,
      ss = scale || shot.ss || 2,
      frames = Math.round(shot.T * fps),
      DT = R.DT;
    const w = begin(shot.cfg, shot.seed || 7, W * ss, H * ss),
      v = R.v,
      gl = R.gl,
      S = context(w);
    shot.setup?.(S);
    w.ev.length = 0;
    const speed = (t) => (typeof shot.speed === 'function' ? shot.speed(t) : (shot.speed ?? 1.5)),
      acts = (shot.at || []).map((a) => ({ t: a[0], f: a[1] })),
      sounds = [],
      buf = new Uint8Array(W * ss * H * ss * 4),
      track = [];
    let acc = 0,
      sent = 0;
    // how far a large beast's body reaches into a wall, gate or building, to catch staging where one stands in stone:
    // the worst case for each kind of unit, as [tiles of overlap, the second it happened, what it touched]
    const near = (S.note.near = {}),
      crowd = (t) => {
        for (const u of w.units) {
          const d = R.UNITS[u.type];
          if (u.dead || u.inside || d.domain === 'air' || d.cat === 'ship' || u.r < 0.4) continue;
          for (const b of w.blds) {
            if (R.BUILDINGS[b.type].walk || b.type === 'farm') continue;
            const dx = Math.max(b.tx - u.x, 0, u.x - b.tx - b.w),
              dz = Math.max(b.tz - u.z, 0, u.z - b.tz - b.d),
              over = +(u.r - Math.hypot(dx, dz)).toFixed(2);
            if (over > (near[u.type]?.[0] ?? 0.3)) near[u.type] = [over, +t.toFixed(2), b.type];
          }
        }
      };
    const frame = (t, f, draw) => {
      // the page's chance starts anew with every frame: whatever else the page does between two frames (music, the
      // models that are still being made) cannot change what the next one looks like
      window.__seed(Math.imul(shot.seed || 7, 0x9e3779b1) + f);
      for (const a of acts)
        if (!a.done && t >= a.t) {
          a.done = 1;
          a.f(S);
        }
      const sp = speed(t);
      acc += sp / fps;
      while (acc >= DT) {
        w.step();
        acc -= DT;
        for (const e of w.ev) {
          v.event(e);
          if (f >= 0) sound(e, f, sounds);
        }
        w.ev.length = 0;
      }
      // The game tints whatever was just struck pink for a moment. In a video that reads as a fault, so the recording forgets
      // the blow before it draws (only the renderer and the health bars read lastHit). A shot may ask for it back with flash: true.
      if (!shot.flash) {
        for (const u of w.units) u.lastHit = -99;
        for (const b of w.blds) b.lastHit = -99;
      }
      if (f >= 0 && f % 6 === 0) crowd(t);
      S.alpha = Math.min(1, acc / DT);
      const c = camAt(shot.cam, t, shot.T, S);
      v.tx = c[0];
      v.tz = c[1];
      v.zoom = c[2] * ss;
      if (f >= 0) track.push(c);
      if (draw) v.frame(Math.min(1, acc / DT), 1 / fps, { speed: sp });
    };
    // the time before the shot: the world runs unseen, and the last three seconds are drawn so dust, smoke and fog have settled
    const pre = Math.round((shot.pre || 0) * fps);
    for (let f = -pre; f < 0; f++) frame(f / fps, f, f > -180);
    const t0 = performance.now();
    for (let f = 0; f < frames; f++) {
      frame(f / fps, f, true);
      if (only && !only.includes(f)) continue;
      gl.readPixels(0, 0, W * ss, H * ss, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      await post(buf);
      sent++;
      if (!only && f % 120 === 119)
        R.log(
          name,
          f + 1,
          '/',
          frames,
          ((performance.now() - t0) / (f + 1)).toFixed(0) + ' ms a frame',
        );
    }
    // how unevenly the camera moved: the largest change of its step from one frame to the next, in pixels of the finished picture
    let jerk = 0;
    for (let i = 2; i < track.length; i++) {
      const [a, b, c] = [track[i - 2], track[i - 1], track[i]],
        dx = c[0] - 2 * b[0] + a[0],
        dz = c[1] - 2 * b[1] + a[1];
      jerk = Math.max(jerk, Math.hypot((dx - dz) * 39.6, (dx + dz) * 19.8) * c[2]);
    }
    return {
      name,
      frames: sent,
      w: W * ss,
      h: H * ss,
      sounds,
      note: S.note,
      jerk: +jerk.toFixed(3),
    };
  };

  // A picture of the whole map, to choose places from. Returns what the frame shows.
  R.survey = async (cfg, zoom = 0.25) => {
    const w = begin(cfg, 7, 1920, 1080),
      v = R.v,
      gl = R.gl;
    v.tx = v.tz = w.N / 2;
    v.zoom = zoom;
    for (let i = 0; i < 12; i++) v.frame(1, 1 / 60, {});
    const buf = new Uint8Array(1920 * 1080 * 4);
    gl.readPixels(0, 0, 1920, 1080, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    await post(buf);
    return { N: w.N, starts: w.map.starts, w: 1920, h: 1080 };
  };
})();
