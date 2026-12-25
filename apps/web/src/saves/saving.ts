// Saving and loading as the player does it: the running battle goes to the saves, and a saved one takes its place.
import type { Battle, Game } from '../game/game.ts';
import { startSaved, tryStart } from '../game/start.ts';
import { download, fileName, fileText } from './file.ts';
import { screenPicture } from './picture.ts';
import type { SaveInfo, StoredBattle, Trouble } from './record.ts';
import { describe, freshName, troubleOf } from './record.ts';
import type { Snapshot } from './saves.ts';
import { GAME_VERSION } from '../page/version.ts';
import { battleSaved } from '../telemetry/battle.ts';
import { savesFailed } from '../telemetry/saves.ts';
import { TROUBLE } from './words.ts';

/**
 * The battle that can be saved now. Those between friends are not: a computer minds the town, and the seat is kept.
 * Nor is one that an error has broken.
 */
const running = (g: Game): Battle | null =>
  g.net || g.ended || g.broken || g.show?.outcome ? null : g.battle;

function snapshot(g: Battle): Snapshot {
  const { w, v } = g;
  const stored: StoredBattle = {
    ...w.save(),
    when: Date.now(),
    cam: [v.tx, v.tz],
    ...(g.show && { show: g.show.save() }),
  };
  let picture = '';
  try {
    picture = screenPicture(v);
  } catch (e) {
    console.warn('No picture for the saved battle', e);
  }
  return { battle: g.battleId, text: JSON.stringify(stored), about: describe(w, g.me), picture };
}

/** Why the last save without being asked did not work, or null. */
let failure: Trouble | null = null;

/** Never fails: false when there was nothing to save or it did not work. The player hears of that once a battle. */
async function quietly(g: Game, how: (now: Snapshot) => Promise<void>): Promise<boolean> {
  const b = running(g);
  if (!b) {
    return false;
  }
  const { battleId } = b;
  b.saveT = 0;
  try {
    await how(snapshot(b));
    failure = null;
    return true;
  } catch (e) {
    savesFailed(e);
    failure = troubleOf(e);
    if (g.warned !== battleId && g.battleId === battleId) {
      g.warned = battleId;
      g.ui?.log(`This battle is not being saved. ${TROUBLE[failure]}`, true);
    }
    return false;
  }
}

/**
 * Saves the running battle now, beside what is saved already: nothing older is replaced. For moments such as a fault in
 * the game loop. True once it is stored. It never throws, and does nothing without a battle against computers.
 */
export const saveNow = (g: Game): Promise<boolean> => quietly(g, (now) => g.saves.auto(now, true));

/** The save the game makes every now and then. */
export const autosave = (g: Game): Promise<boolean> => quietly(g, (now) => g.saves.auto(now));

/** The browser may close a page that is out of sight without another word. */
export const saveBeforeLeaving = (g: Game): Promise<boolean> =>
  quietly(g, (now) => g.saves.leaving(now));

/** Saves under a name. Throws a SaveError when it does not work. */
export async function saveAs(g: Game, name: string): Promise<SaveInfo | null> {
  const b = running(g);
  if (!b) {
    return null;
  }
  const info = await g.saves.byHand(snapshot(b), name);
  battleSaved();
  // asks the browser not to clear these when it runs out of room
  (navigator.storage as StorageManager | undefined)?.persist?.().catch(() => {});
  return info;
}

/** The running battle as a file. This works even when the browser stores nothing. */
export function saveToFile(g: Game, name = ''): void {
  const b = running(g);
  if (b) {
    const now = snapshot(b);
    const info = {
      name: name || freshName(now.about, []),
      when: Date.now(),
      version: GAME_VERSION,
    };
    download(fileName(info.name), fileText(info, now.text));
  }
}

// ---- leaving the running battle
/** What was about to happen when saving did not work. */
let after: (() => void) | null = null;
export const whyNotSaved = (): string => TROUBLE[failure ?? 'blocked'];

/** Saves the running battle and goes on, or asks when it cannot be saved. */
export async function leaveBattle(g: Game, then: () => void): Promise<void> {
  const from = g.battleId;
  if (!running(g) || (await autosave(g))) {
    then();
  } else if (running(g) && g.battleId === from) {
    after = then;
    g.shut();
    g.openDialog('unsaved');
  }
}

/** The player lets the battle go. */
export function leaveAnyway(g: Game): void {
  const then = after;
  after = null;
  g.shut();
  then?.();
}

/** Opens a saved battle. Throws a SaveError when it does not open, and the running battle stays as it is. */
export async function loadBattle(g: Game, id: string): Promise<void> {
  const opened = await g.saves.load(id); // first, because saving the running battle may replace this one
  await leaveBattle(g, () => tryStart(g, () => startSaved(g, opened)));
}
