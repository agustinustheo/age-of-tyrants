// How to play.
import type { Game } from '../game/game.ts';
import { docs } from '../page/docs.ts';
import { btn } from '../screens/parts.ts';

/** What a player can do, and how. */
const KEYS_AND_CLICKS: readonly [what: string, how: string][] = [
  ['Select', 'Click or drag a box'],
  ['Select all of one kind on screen', 'Double-click'],
  ['Select what stands behind it', 'Click the same spot again'],
  ['Add to or take from the selection', 'Shift or Ctrl + click or box'],
  ['Box soldiers only', 'Alt + drag'],
  ['Move, attack, gather, build', 'Right-click'],
  ['Queue orders', 'Shift + right-click'],
  ['Enter a building', 'Alt + right-click'],
  ['Command buttons', 'Q Y E R T / J K L F G / Z X C V B'],
  ['Scroll the map', 'W A S D, arrows, screen edge, middle-drag'],
  ['Zoom in / out', 'Scroll up / down, or pinch'],
  ['Set a group', 'Ctrl + 0–9'],
  ['Call a group, go to it, add it', '0–9, twice, Shift + 0–9'],
  ['What villagers without orders do', 'I, or the button on the map'],
  ['What they gather first', 'Click the food, wood, gold or stone you have'],
  ['Keep training a unit, or stop', 'Right-click its button, or Alt + its key'],
  ['Next idle villager / soldier', '. and ,'],
  ['All idle villagers / soldiers', 'Shift + . and ,'],
  ['Whole army', 'M'],
  ['Call your allies when you are attacked', 'N'],
  ['Town center', 'H'],
  ['Go to barracks, range, pens, aerie, siege, castle', 'Ctrl + B A L J K V'],
  ['Go to dock, smith, market, shrine, scriptorium', 'Ctrl + D S M Y U'],
  ['Go to mill, mining, lumber camp', 'Ctrl + I G Z'],
  ['Select all of that building', 'Ctrl + Shift + its key'],
  ['All military buildings', 'Ctrl + Shift + Space'],
  ['Go to the selection / last alarm', 'Space / Home'],
  ['Remove one / all selected', 'Del / Shift + Del'],
  ['Turn a gate', 'R while placing'],
  ['Pause / speed', 'P or F3, + −'],
  ['Report a bug', 'F8'],
  ['Talk, when playing with friends', 'Enter'],
  ['Touch', 'Tap to order, drag to scroll, hold to box, pinch to zoom'],
  ['Touch: keep training a unit, or stop', 'Hold its button'],
];

const rules = (): string =>
  `<p style="max-width:70ch">Villagers gather food, wood, gold and stone and raise buildings. They fish from the shore where they can reach a shoal, and fishing boats work further out. Buildings train troops and research upgrades. Villagers without an order find work by themselves, and an order from you always goes first.</p><p style="max-width:70ch">Advance through four ages, then destroy your enemies, hold a Wonder for 200 seconds, or keep every amber relic in your shrines for as long. A side whose last Town Center falls before the Fang Age cannot build another and loses at once. If no side can rebuild, the side with the most units and finished buildings wins after 5 minutes; walls, gates and herd animals do not count.</p><p style="max-width:70ch">To see computer players fight each other, open New battle and choose Watch. There is more about all of this in the <a href="${docs()}" target="_blank" rel="noopener">docs</a>.</p><h3>Counters</h3><p style="max-width:70ch">Spearmen stop mounts and heavy beasts. Skirmishers beat archers and bring down flyers. Mounts run down archers and siege. Only ranged units, towers, castles and other flyers can hit flyers. Siege beasts, bombers and cannon break buildings.</p><h3>Controls</h3>`;

const WATCHING: readonly [what: string, how: string][] = [
  ['Follow one player', '1–6, or click the name'],
  ['See only what that player sees', 'V'],
  ['Move the camera yourself', 'Drag, W A S D or arrows'],
  ['Zoom in / out', 'Scroll up / down, or pinch'],
  ['Back to the director', 'Space'],
  ['Show only the battle', 'H'],
  ['Show everything again', 'H, Esc, or a click'],
  ['Slower / faster', '− / +'],
  ['Pause', 'P or F3'],
  ['Look at a unit or building', 'Click'],
];

/** The same with fingers. */
const TOUCHING: readonly [what: string, how: string][] = [
  ['Follow one player', 'Tap the name'],
  ['Move the camera yourself', 'Drag'],
  ['Zoom in / out', 'Two fingers'],
  ['Go somewhere at once', 'Tap the map'],
  ['Show only the battle', 'Tap the eye'],
  ['Show everything again', 'Tap the picture'],
  ['Look at a unit or building', 'Tap it'],
];
/** In a battle between friends the players set the pace. */
const OWN_PACE: readonly string[] = ['Slower / faster', 'Pause'];

function howToWatch(friends: boolean): string {
  const text = friends
    ? 'Your friends fight, and the director moves the camera to what matters. You see the whole map, so do not tell anyone what the others are up to.'
    : 'Computer players fight, and the director moves the camera to what matters. At the speed Auto quiet times pass quickly and fights run slower.';
  const list = matchMedia('(pointer: coarse)').matches ? TOUCHING : WATCHING;
  return page(
    'How to watch',
    `<p style="max-width:70ch;margin-bottom:10px">${text}</p>`,
    list.filter(([what]) => !friends || !OWN_PACE.includes(what)),
  );
}

/** During a battle that is watched it says how to watch. */
export const helpDialog = (g: Game): string =>
  g.show ? howToWatch(!!g.net) : page('How to play', rules(), KEYS_AND_CLICKS);

const page = (
  title: string,
  text: string,
  keys: readonly (readonly [what: string, how: string])[],
): string =>
  `<h2>${title}</h2>${text}<div class="keys">${keys
    .map(([what, how]) => `<p><span>${what}</span><kbd>${how}</kbd></p>`)
    .join('')}</div><div class="row" style="margin-top:16px">${btn('shut', 'Got it', 'go')}</div>`;
