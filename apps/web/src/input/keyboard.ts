// The keyboard.
import type { BuildingId } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import { callAllies } from '../game/call.ts';
import type { Battle, Game } from '../game/game.ts';
import { changePace, destroy } from '../game/orders.ts';
import { cycle, selectArmy, selectEvery, selectIdle } from '../game/selecting.ts';
import { KEYS } from '../hud/commands.ts';
import { hidePanels, nextPace } from '../hud/watch.ts';
import type { Show } from '../watch/show.ts';
import { zoomAt } from './camera.ts';

/**
 * Goes to a building with Ctrl, or selects all of its kind with Ctrl + Shift: the default keys of Age of Empires 2,
 * plus J for our aeries.
 */
const GOTO: Partial<Record<string, BuildingId>> = {
  KeyB: 'barracks',
  KeyA: 'range',
  KeyL: 'stable',
  KeyJ: 'aerie',
  KeyK: 'siege',
  KeyV: 'castle',
  KeyD: 'dock',
  KeyS: 'blacksmith',
  KeyM: 'market',
  KeyY: 'shrine',
  KeyU: 'university',
  KeyI: 'mill',
  KeyG: 'mining',
  KeyZ: 'lumber',
  KeyH: 'tc',
};
const WARLIKE: readonly BuildingId[] = ['barracks', 'range', 'stable', 'aerie', 'siege', 'castle'];
/** Keys the browser would use itself. */
const OURS = /^(F1|F2|F3|Tab|Space|Arrow|Slash|Alt|Home)/;
/** The last group that was called, to notice the second press. */
let called: { n: string; t: number } | null = null;

export function listenToKeys(g: Game): void {
  addEventListener('keydown', (e) => keydown(g, e));
  addEventListener('keyup', (e) => {
    if (/^(Meta|Control|Alt)/.test(e.code)) {
      g.keys.clear(); // the browser does not report other keys let go meanwhile
    }
    g.keys.delete(e.code);
  });
  addEventListener('blur', () => {
    g.keys.clear();
    g.pointer.edge = false;
  });
}

function keydown(game: Game, e: KeyboardEvent): void {
  const g = game.battle;
  if (!g) {
    if (e.key === 'Escape' && game.dialog) {
      game.shut();
    }
    return;
  }
  const c = e.code;
  if (
    c !== 'Escape' &&
    e.target instanceof Element &&
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
  ) {
    return;
  }
  if (OURS.test(c) && (!g.dialog || c.startsWith('F'))) {
    e.preventDefault(); // but a dialog needs Tab, Space and the arrows
  }
  if (c === 'Escape') {
    escape(g);
  } else if (g.dialog) {
    if (c === 'F1' || c === 'F2') {
      g.shut();
    }
  } else if (g.net && !g.show && (c === 'Enter' || c === 'NumpadEnter')) {
    e.preventDefault();
    g.talk();
  } else if (g.show) {
    watchKey(g, g.show, e, c);
  } else {
    battleKey(g, e, c);
  }
}

/** Takes back one thing at a time, and opens the menu when nothing is left. */
function escape(g: Battle): void {
  if (g.dialog) {
    g.shut();
  } else if (g.show?.clean) {
    hidePanels(g, false);
  } else if (g.ui.work.open) {
    g.ui.work.toggle(false);
  } else if (g.mode) {
    g.setMode(null);
  } else if (g.ui.page) {
    g.ui.page = null;
    g.ui.refresh(true);
  } else if (g.sel.size) {
    g.select([]);
  } else {
    g.openDialog('menu');
  }
}

function battleKey(g: Battle, e: KeyboardEvent, c: string): void {
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    g.keys.add(c);
  }
  const choice = g.ui.work.open && /^(?:Digit|Numpad)(\d)$/.exec(c)?.[1];
  if (choice) {
    g.ui.work.choose(Number(choice) - 1);
    return;
  }
  const digit = /^Digit(\d)$/.exec(c)?.[1];
  if (digit) {
    groupKey(g, e, digit);
    return;
  }
  if (e.ctrlKey && !e.metaKey && !e.altKey) {
    controlKey(g, e, c);
    return;
  }
  if (e.altKey && !e.metaKey && !e.repeat && c.startsWith('Key') && g.ui.more(KEYS.indexOf(c[3]))) {
    e.preventDefault();
    return;
  }
  if (e.metaKey || e.altKey || (e.repeat && !c.startsWith('Arrow'))) {
    return;
  }
  if (c === 'KeyR' && g.mode?.t === 'build') {
    g.mode.rot = g.mode.rot ? 0 : 1;
    play('click');
    return;
  }
  if (c.startsWith('Key') && g.ui.use(KEYS.indexOf(c[3]), e.shiftKey)) {
    return;
  }
  plainKey(g, c, e.shiftKey);
}

/** With Ctrl a number names the selection. Alone it calls that group, twice or with both Ctrl and Shift it goes there. */
function groupKey(g: Battle, e: KeyboardEvent, n: string): void {
  const held = e.ctrlKey || e.metaKey || e.altKey;
  if (held) {
    e.preventDefault();
  }
  if (held && !e.shiftKey) {
    g.groups[n] = [...g.sel];
    g.ui.log(`Group ${n} set.`);
    return;
  }
  const L = (g.groups[n] || []).flatMap((i) => {
    const x = g.w.get(i);
    return x && !x.dead && !(x.k === 'u' && x.inside) ? [x] : [];
  });
  if (!L.length) {
    return;
  }
  const now = performance.now();
  const twice = called?.n === n && now - called.t < 400;
  called = { n, t: now };
  g.select(L, e.shiftKey && !held);
  if (twice || held) {
    g.v.center(L[0].x, L[0].z);
  }
}

function controlKey(g: Battle, e: KeyboardEvent, c: string): void {
  const to = GOTO[c];
  if (to) {
    e.preventDefault();
    if (e.repeat) {
      return;
    }
    if (e.shiftKey) {
      selectEvery(g, [to]);
    } else {
      cycle(g, to);
    }
  } else if (c === 'Space' && e.shiftKey) {
    selectEvery(g, WARLIKE);
  } else if (c === 'Comma') {
    selectIdle(g, true, true);
  } else if (c === 'Period') {
    selectIdle(g, false, true);
  }
}

/** To a fresh alarm, or else to the selection. */
function lookThere(g: Battle): void {
  const a = g.alarm;
  const [first] = g.mineSel();
  if (a && g.w.tick - (a.seen ??= g.w.tick) < 200) {
    g.v.center(a.x, a.z);
  } else if (first) {
    g.v.center(first.x, first.z);
  }
}

function plainKey(g: Battle, c: string, shift: boolean): void {
  switch (c) {
    case 'Period':
      selectIdle(g, false, shift);
      break;
    case 'Comma':
      selectIdle(g, true, shift);
      break;
    case 'KeyM':
      selectArmy(g);
      break;
    case 'KeyN':
      callAllies(g);
      break;
    case 'KeyI':
      g.ui.work.toggle();
      break;
    case 'KeyH':
      cycle(g, 'tc');
      break;
    case 'Home':
      if (g.alarm) {
        g.v.center(g.alarm.x, g.alarm.z);
      }
      break;
    case 'Space':
      lookThere(g);
      break;
    case 'F3':
    case 'KeyP':
    case 'Pause':
      g.pause();
      break;
    case 'F1':
    case 'Slash':
      g.openDialog('help');
      break;
    case 'F2':
      g.openDialog('tree');
      break;
    case 'Delete':
    case 'Backspace':
      destroy(g, shift);
      break;
    case 'Equal':
    case 'NumpadAdd':
      changePace(g, 1);
      break;
    case 'Minus':
    case 'NumpadSubtract':
      changePace(g, -1);
      break;
    case 'PageUp':
      zoomAt(g.v, 1, innerWidth / 2, innerHeight / 2);
      break;
    case 'PageDown':
      zoomAt(g.v, -1, innerWidth / 2, innerHeight / 2);
      break;
  }
}

/** The keys of someone who only watches. */
function watchKey(g: Battle, show: Show, e: KeyboardEvent, c: string): void {
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }
  g.keys.add(c);
  if (e.repeat) {
    return;
  }
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(c)?.[1];
  if (digit) {
    show.follow(Number(digit));
  }
  switch (c) {
    case 'Space':
      show.direct();
      break;
    case 'KeyV':
      show.look();
      break;
    case 'KeyH':
      hidePanels(g, !show.clean);
      break;
    case 'Equal':
    case 'NumpadAdd':
      nextPace(show, 1);
      break;
    case 'Minus':
    case 'NumpadSubtract':
      nextPace(show, -1);
      break;
    case 'KeyP':
    case 'F3':
    case 'Pause':
    case 'F1':
    case 'Slash':
    case 'PageUp':
    case 'PageDown':
      plainKey(g, c, false);
      break;
  }
  g.ui.refresh();
}
