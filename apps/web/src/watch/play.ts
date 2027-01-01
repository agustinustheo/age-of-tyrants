// Runs a battle that is watched, once for every picture.
import { DT } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import { sound, STANDOFF } from '../game/news.ts';
import { play } from '../audio/play.ts';
import { $ } from '../page/dom.ts';
import { savesFailed } from '../telemetry/saves.ts';
import type { Show } from './show.ts';
import { LAST } from './show.ts';

/** Milliseconds the simulation may take of one picture. */
const BUDGET = 18;
/** Seconds between the end of the last shot and the card. */
const BREATH = 1.6;
/** Seconds between two autosaves. They wait for a cut, where a small pause does not show, but not for long. */
const SAVE = { soon: 60, late: 120 };

const veil = $('#veil');

/** Goes on by dt seconds. `still` when the battle is paused. */
export function runShow(g: Battle, show: Show, dt: number, still: boolean): void {
  if (g.net) {
    // the match plays the turns of the players
    show.tick();
    g.drain();
  } else if (!still) {
    advance(g, show, dt);
    g.drain();
    if (show.checkTime()) {
      play('age');
    }
  }
  show.frame(g.v, still ? 0 : dt);
  const { watching, crane } = show;
  const eyes = watching.by === 'player' && watching.eyes ? watching.p : 0;
  g.v.reveal = !eyes;
  g.v.me = eyes;
  veil.style.opacity = String(crane.veil);
  g.speed = g.net ? g.net.speed : show.pacer.now;
  // a clean picture stays clean: the card waits until the viewer comes back
  if (show.outcome && show.over > LAST - BREATH && !show.clean && !g.ended) {
    g.finish({ won: true, why: show.outcome.why });
  }
}

/** As many ticks as fit. A slow computer plays slower, and the viewer is told. */
function advance(g: Battle, show: Show, dt: number): void {
  const { w } = g;
  if (show.outcome?.why === 'time') {
    return; // the battle ends on that tick
  }
  g.acc += dt * g.speed;
  const t0 = performance.now();
  let played = 0;
  while (g.acc >= DT && !show.timeUp) {
    w.step();
    g.acc -= DT;
    played += DT;
    if (!show.outcome) {
      show.tick();
    }
    if (performance.now() - t0 > BUDGET) {
      break;
    }
  }
  show.measure(played, dt);
  // what did not fit is dropped, or it would never catch up
  g.acc = Math.min(g.acc, DT);
}

/** A good moment to save by itself: right behind a cut. */
export const timeToSave = (show: Show, since: number): boolean =>
  !show.outcome && (since > SAVE.late || (since > SAVE.soon && show.crane.veil > 0.9));

/** What happened, for the eyes and ears of someone who watches. */
export function tellShow(g: Battle, show: Show): void {
  const { w, v } = g;
  const news = w.ev;
  w.ev = [];
  /** At high speed as much is heard in a second as at a brisk one. */
  const share = g.net?.behind ? 0 : Math.min(1, 2 / g.speed);
  for (const e of news) {
    v.event(e);
    if ('x' in e && v.inView(e.x, e.z, 1) && v.seesSpot(e.x, e.z)) {
      const large = share > 0 && (e.t === 'ruin' || e.t === 'boom');
      if (large || share === 1 || Math.random() < share) {
        sound(g, e, (v.screen(e.x, 0, e.z)[0] / innerWidth) * 1.6 - 0.8);
      }
    }
    switch (e.t) {
      case 'age':
        if (show.cast.includes(e.p)) {
          play('age');
        }
        break;
      case 'hold': {
        const p = w.players[e.p];
        play('alarm');
        g.ui.log(
          `${p.name}: ${e.why === 'wonder' ? 'a Wonder' : 'every relic'}. 200 seconds remain.`,
          true,
        );
        break;
      }
      case 'standoff':
        play(e.on ? 'alarm' : 'relic');
        g.ui.log(STANDOFF[e.on ? 'on' : 'off'], e.on);
        break;
      case 'defeat':
        g.ui.log(`Defeated: ${w.players[e.p].name}.`, true);
        break;
      case 'over':
        if (!g.net) {
          g.saves.finish(g.battleId).catch(savesFailed);
        }
        break;
    }
  }
  show.hear(news);
}
