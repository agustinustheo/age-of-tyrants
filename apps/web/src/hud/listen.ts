// Clicks and tooltips on the panels.
import type { ResourceKey } from '@tyrants/sim';
import { RES } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle } from '../game/game.ts';
import { keepTraining } from '../game/orders.ts';
import { $, under } from '../page/dom.ts';
import type { Glyph } from '../page/glyphs.ts';
import { svg } from '../page/glyphs.ts';
import type { Hud } from './hud.ts';
import { ORDER } from './resources.ts';
import type { Tip } from './tooltip.ts';

/** Panels are drawn again often, so they act on press. A click without one comes from the keyboard. */
export function onPress(el: HTMLElement, f: (e: MouseEvent) => void): void {
  el.addEventListener('pointerdown', (e) => {
    if (!e.button) {
      f(e);
    }
  });
  el.addEventListener('click', (e) => {
    if (!e.detail) {
      f(e);
    }
  });
}

export function onHover(
  ui: Hud,
  el: HTMLElement,
  f: (e: PointerEvent) => Tip | null | undefined,
): void {
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') {
      ui.tip(f(e), e);
    }
  });
  el.addEventListener('pointerleave', () => ui.tip(null));
}

export function listenToPanels(g: Battle, ui: Hud): void {
  const grid = $('#cmd');
  listenToGrid(ui, grid);
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
  onHover(ui, grid, (e) => ui.items[Number(under(e, '.c')?.dataset.i)]);

  const info = $('#info');
  onPress(info, (e) => {
    const job = under(e, '[data-q]');
    const again = under(e, '[data-rep]');
    const unit = under(e, '[data-u]');
    if (job) {
      cancelJob(g, Number(job.dataset.q));
    } else if (again) {
      stopRepeat(g);
    } else if (unit) {
      narrow(g, Number(unit.dataset.u), e);
    }
  });
  onHover(ui, info, (e) => {
    const s = under(e, '[data-tip]');
    return s?.dataset.tip === undefined ? null : { name: s.dataset.tip, text: s.dataset.d ?? '' };
  });
  onHover(ui, $('#res'), (e) => resourceTip(ui, under(e, '.res')?.dataset.k));

  tools(g, ui);
  $('#hud').addEventListener('click', (e) => {
    if (e.detail) {
      under(e, 'button')?.blur(); // so Enter or Space does not press it again
    }
  });
}

/** Milliseconds a finger rests on a button until that means more than a tap. */
const HOLD = 420;

/** A press uses a button. The right button, or a finger that stays, has it go on training. */
function listenToGrid(ui: Hud, grid: HTMLElement): void {
  let resting: { i: number; timer: number } | null = null;
  const lift = (tap: boolean) => {
    const was = resting;
    resting = null;
    if (was) {
      clearTimeout(was.timer);
      if (tap) {
        ui.use(was.i, false);
      }
    }
  };
  grid.addEventListener('pointerdown', (e) => {
    const b = under(e, '.c');
    const i = Number(b?.dataset.i);
    if (!b) {
      return;
    }
    if (e.button === 2 || (e.ctrlKey && !e.button)) {
      ui.more(i);
    } else if (e.pointerType === 'touch' && ui.items[i]?.hold) {
      lift(false);
      const timer = window.setTimeout(() => {
        resting = null;
        ui.more(i);
        navigator.vibrate?.(15);
      }, HOLD);
      resting = { i, timer };
    } else if (!e.button) {
      ui.use(i, e.shiftKey);
    }
  });
  addEventListener('pointerup', () => lift(true));
  addEventListener('pointercancel', () => lift(false));
  grid.addEventListener('click', (e) => {
    const b = under(e, '.c');
    if (b && !e.detail) {
      ui.use(Number(b.dataset.i), e.shiftKey);
    }
  });
}

/** The building that is selected stops training by itself. */
function stopRepeat(g: Battle): void {
  const [b] = g.mineSel();
  if (b?.k === 'b' && b.rep) {
    keepTraining(g, [b], b.rep, false);
  }
  g.ui.refresh(true);
}

function cancelJob(g: Battle, place: number): void {
  const [id] = g.sel;
  const job = g.w.getBuilding(id)?.q[place];
  if (job) {
    g.cmd(['cancel', id, place, job.id]);
  }
  play('click');
  g.ui.refresh(true);
}

/** A click in a mixed selection: only this one, with Shift all but this one, with Ctrl all of its kind. */
function narrow(g: Battle, id: number, e: MouseEvent): void {
  if (e.shiftKey) {
    g.sel.delete(id);
  } else if (e.ctrlKey || e.metaKey) {
    const type = g.w.get(id)?.type;
    for (const i of [...g.sel]) {
      if (g.w.get(i)?.type !== type) {
        g.sel.delete(i);
      }
    }
  } else {
    g.sel.clear();
    g.sel.add(id);
  }
  g.ui.refresh(true);
}

const SOURCE: Record<ResourceKey, string> = {
  f: 'From berries, herds, hunting, farms and fish. Villagers fish from the shore, boats anywhere.',
  w: 'From trees.',
  g: 'From gold veins, relics in a shrine, or the market.',
  s: 'From stone outcrops. Used for castles, towers and walls.',
};
function resourceTip(ui: Hud, k: string | undefined): Tip | null {
  if (k === 'pop') {
    return {
      name: 'Population',
      text: 'Units you have and the most your houses can support. Build houses, town centers and castles to raise it.',
    };
  }
  const key = ORDER.find((r) => r === k);
  return key
    ? {
        name: RES[key],
        text: `${SOURCE[key]} ${ui.workers[key]} villagers on it now.${ui.work.tipFor(key)}`,
      }
    : null;
}

/** The buttons at the top right. */
function tools(g: Battle, ui: Hud): void {
  const T: { id: Glyph; name: string; key: string; run(): void }[] = [
    { id: 'chat', name: 'Talk to the others', key: 'Enter', run: () => g.talk() },
    { id: 'tree', name: 'Tech tree', key: 'F2', run: () => g.openDialog('tree') },
    { id: 'pause', name: 'Pause', key: 'P', run: () => g.pause() },
    { id: 'help', name: 'How to play', key: 'F1', run: () => g.openDialog('help') },
    { id: 'menu', name: 'Game menu', key: 'Esc', run: () => g.openDialog('menu') },
  ];
  const tipOf = new Map(T.map(({ id, name, key }) => [id as string, { name, key } satisfies Tip]));
  const box = $('#tools');
  box.innerHTML =
    '<time></time>' +
    T.map(
      (t) =>
        `<button class="tool" type="button" aria-label="${t.name}" data-t="${t.id}">${svg(t.id)}</button>`,
    ).join('');
  box.onclick = (e) => {
    const id = under(e, '.tool')?.dataset.t;
    const t = T.find((x) => x.id === id);
    if (t) {
      play('click');
      t.run();
    }
  };
  onHover(ui, box, (e) => tipOf.get(under(e, '.tool')?.dataset.t ?? ''));
}
