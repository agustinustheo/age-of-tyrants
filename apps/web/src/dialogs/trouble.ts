// What the player sees when a battle has thrown an error.
import type { Game } from '../game/game.ts';
import { btn } from '../screens/parts.ts';
import { trouble } from '../telemetry/trouble.ts';

const KEPT = {
  saved: 'Your battle is saved.',
  'older save': 'This moment could not be saved, but your last save is still there.',
  nothing: 'This battle could not be saved.',
  friends: 'Your friends play on, and you can come back to your town.',
};

export function troubleDialog(g: Game): string {
  const { kept, again } = trouble ?? { kept: 'nothing', again: false };
  const advice = again
    ? 'It has happened again. Leave the battle, and open it once more from the title screen.'
    : 'You can go on playing. If the battle does not move, leave it and come back.';
  return `<div class="trouble"><h2>Something went wrong</h2><p>The game ran into an error. ${KEPT[kept]}</p><p>${advice}</p><div class="row">${btn('goOn', 'Go on', again ? '' : 'go')}${btn('report', 'Report a bug')}${btn('quit', g.net ? 'Leave the battle' : 'Main menu', again ? 'go' : '')}</div></div>`;
}
