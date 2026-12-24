// Roll up to zoom in, down to zoom out. Macs turn the wheel's direction round unless told not to, and a page cannot see
// that setting, so the menu can swap it.
import type { Game } from '../game/game.ts';
import { readWheel, writeWheel } from '../page/storage.ts';
import { zoomAt } from './camera.ts';

const mac = navigator.platform.includes('Mac');
let reversed = readWheel();

export const wheelReversed = (): boolean => reversed;
export function reverseWheel(on: boolean): void {
  reversed = on;
  writeWheel(on);
}

export function listenToWheel(g: Game, field: HTMLElement): void {
  /** What was rolled since the last step, and when it last rolled and stepped. */
  let sum = 0;
  let at = 0;
  let step = 0;
  field.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const d = e.deltaMode ? e.deltaY * 30 : e.deltaY;
      if (!g.battle || !d) {
        return;
      }
      const now = performance.now();
      const by = e.ctrlKey ? -d * 8 : mac !== reversed ? d : -d; // with Ctrl it is a pinch on a trackpad
      sum = now - at > 180 || Math.sign(by) !== Math.sign(sum) ? Math.sign(by) * 100 : sum + by;
      at = now;
      if (Math.abs(sum) < 100 || now - step < 110) {
        return; // the first touch of the wheel counts, however small
      }
      step = now;
      sum = Math.sign(by);
      zoomAt(g.battle.v, Math.sign(by), e.clientX, e.clientY);
    },
    { passive: false },
  );
}
