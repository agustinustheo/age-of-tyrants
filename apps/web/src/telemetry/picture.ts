// A picture of the battlefield for a bug report. The panels, with the chat and the names, are not in it.
import type { Game } from '../game/game.ts';
import { $, context } from '../page/dom.ts';

/** The most pixels across. */
const WIDE = 1280;

/** A JPEG as a data: address, or null without a battle or when it cannot be drawn. */
export function photograph(g: Game): string | null {
  const { battle } = g;
  if (!battle) {
    return null;
  }
  try {
    const { v } = battle;
    const small = document.createElement('canvas');
    small.width = Math.min(WIDE, v.w);
    small.height = Math.round((v.h * small.width) / v.w);
    const x = context(small);
    // the picture on the screen is gone once the browser has shown it, so it is drawn again
    v.frame(1, 0, { sel: g.sel, speed: g.speed });
    for (const layer of ['#gl', '#over']) {
      x.drawImage($<HTMLCanvasElement>(layer), 0, 0, small.width, small.height);
    }
    return small.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}
