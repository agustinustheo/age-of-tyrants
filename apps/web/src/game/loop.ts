// The frame loop: moves the camera, plays the simulation in fixed steps, and draws.
import type { Fighter } from '@tyrants/sim';
import { DT, UNITS, WATER_Y } from '@tyrants/sim';
import { updateCursor } from '../input/aim.ts';
import { scroll } from '../input/camera.ts';
import { frames } from '../telemetry/battle.ts';
import { guard } from '../telemetry/trouble.ts';
import { autosave } from '../saves/saving.ts';
import type { Reach } from '../view/marks.ts';
import { MARK_TIME } from '../view/marks.ts';
import { stayAwake } from '../watch/awake.ts';
import { runShow, timeToSave } from '../watch/play.ts';
import type { Battle, Game } from './game.ts';
import { drawOverlay } from './overlay.ts';
import { plan } from './placing.ts';

const NOTHING: ReadonlySet<number> = new Set();
/** Seconds between two saves the player does not ask for. */
const AUTOSAVE = 45;
/** Milliseconds between two pictures there, a little less than two of a usual screen. */
const SPARE = 30;

export function runLoop(g: Game): void {
  let prev = performance.now();
  /** Seconds since the panels were last refreshed. */
  let stale = 0;
  /** Seconds since it was last seen what is under the pointer. */
  let aim = 0;

  /** A phone that only shows a battle stays cooler and lasts longer with half the pictures. */
  const phone = matchMedia('(pointer: coarse)');

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (phone.matches && g.show && !g.pointer.drag && now - prev < SPARE) {
      return;
    }
    const dt = Math.min(0.1, (now - prev) / 1000);
    if (g.battle && !g.held) {
      frames.add(now - prev);
    }
    prev = now;
    guard(g, 'the frame loop', () => play(dt));
  };
  const play = (dt: number) => {
    if (!g.battle) {
      stayAwake(false);
      return;
    }
    scroll(g.battle, dt);
    if (g.net) {
      g.net.tick(performance.now() / 1000);
      g.speed = g.net.speed;
    }
    const b = g.battle; // the match may have begun another one
    if (!b) {
      return;
    }
    if (b.show) {
      const { net } = b;
      runShow(b, b.show, dt, net ? net.halt || !!net.paused : b.held);
    } else if (b.net) {
      b.drain();
    } else if (!b.held && !(b.ended && b.w.over)) {
      advance(b, dt);
    }
    draw(b, dt);
    stale += dt;
    if (stale > 0.12) {
      stale = 0;
      b.ui.refresh(true);
      stayAwake(!!b.show && !b.paused && !b.ended);
    }
    aim += dt;
    if (aim > 0.05) {
      aim = 0;
      updateCursor(b);
    }
    if (b.show) {
      if (!b.net && !b.held && !b.ended && timeToSave(b.show, (b.saveT += dt))) {
        void autosave(b);
      }
    } else if (!b.held && !b.ended && !b.net && (b.saveT += dt) > AUTOSAVE) {
      void autosave(b);
    }
  };
  requestAnimationFrame(frame);
}

/** As many ticks as fit in dt at this speed. A slow computer plays slower instead of falling behind. */
function advance(g: Battle, dt: number): void {
  g.acc += dt * g.speed;
  const t0 = performance.now();
  for (let n = 0; g.acc >= DT && n < 8; n++) {
    g.w.step();
    g.acc -= DT;
    if (performance.now() - t0 > 28) {
      g.acc = Math.min(g.acc, DT);
      break;
    }
  }
  if (g.acc > DT * 4) {
    g.acc = 0;
  }
  g.drain();
}

function draw(g: Battle, dt: number): void {
  const { v, w, net, mode, pointer } = g;
  for (const m of g.marks) {
    m.t += dt;
  }
  g.marks = g.marks.filter((m) => m.t < MARK_TIME);
  const es = g.mineSel();
  const { color } = w.players[g.me];
  g.ghosts =
    mode?.t === 'build' && (pointer.inside || pointer.drag?.touch || mode.from)
      ? plan(g, mode, pointer.x, pointer.y)
      : null;
  const still = net ? net.halt || !!net.paused : g.held;
  const alpha = net ? net.alpha : g.held ? 1 : Math.min(1, g.acc / DT);
  v.frame(alpha, still ? 0 : dt, {
    sel: g.show?.clean ? NOTHING : g.sel,
    hover: g.hover?.id,
    clean: g.show?.clean,
    rally: es.flatMap((e) =>
      e.k === 'b' && e.rally ? [[e.rally.x, e.rally.z, color] as const] : [],
    ),
    marks: g.marks,
    ghosts: g.ghosts,
    rangeOf: es.length === 1 ? rangeOf(g, es[0]) : null,
    speed: g.speed,
  });
  drawOverlay(g);
}

/** The circle around a building or siege weapon that shoots far. */
function rangeOf(g: Battle, e: Fighter): Reach | null {
  const range = g.w.S(e).range ?? 0;
  if (range <= 2 || (e.k === 'u' && UNITS[e.type].cat !== 'siege')) {
    return null;
  }
  const y = Math.max(WATER_Y, g.w.height(e.x, e.z));
  return [e.x, y, e.z, range + (e.k === 'b' ? e.w / 2 : 0)];
}
