// How to play.
import { btn } from '../screens/parts.ts';

/** What a player can do, and how. */
const KEYS_AND_CLICKS: readonly [what: string, how: string][] = [
  ['Select', 'Click or drag a box'],
  ['Select all of one kind on screen', 'Double-click'],
  ['Add to or take from the selection', 'Shift or Ctrl + click or box'],
  ['Box soldiers only', 'Alt + drag'],
  ['Move, attack, gather, build', 'Right-click'],
  ['Queue orders', 'Shift + right-click'],
  ['Enter a building', 'Alt + right-click'],
  ['Command buttons', 'Q Y E R T / J K L F G / Z X C V B'],
  ['Scroll the map', 'W A S D, arrows, screen edge, middle-drag'],
  ['Zoom in / out', 'Roll the wheel up / down, or pinch'],
  ['Set a group', 'Ctrl + 0–9'],
  ['Call a group, go to it, add it', '0–9, twice, Shift + 0–9'],
  ['Next idle villager / soldier', '. and ,'],
  ['All idle villagers / soldiers', 'Shift + . and ,'],
  ['Whole army', 'M'],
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
];

const RULES =
  '<p style="max-width:70ch">Villagers gather food, wood, gold and stone and raise buildings. They fish from the shore where they can reach a shoal, and fishing boats work further out. Buildings train troops and research upgrades. Advance through four ages, then destroy your enemies, hold a Wonder for 200 seconds, or keep every amber relic in your shrines for as long.</p><h3>Counters</h3><p style="max-width:70ch">Spearmen stop mounts and heavy beasts. Skirmishers beat archers and bring down flyers. Mounts run down archers and siege. Only ranged units, towers, castles and other flyers can hit flyers. Siege beasts, bombers and cannon break buildings.</p><h3>Controls</h3>';

export const helpDialog = (): string =>
  `<h2>How to play</h2>${RULES}<div class="keys">${KEYS_AND_CLICKS.map(
    ([what, how]) => `<p><span>${what}</span><kbd>${how}</kbd></p>`,
  ).join('')}</div><div class="row" style="margin-top:16px">${btn('shut', 'Got it', 'go')}</div>`;
