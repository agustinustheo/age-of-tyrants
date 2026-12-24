import { warm } from '@tyrants/models';
import { Game } from './game/game.ts';
import { runLoop } from './game/loop.ts';
import { listenToChat } from './hud/chat.ts';
import { listenToKeys } from './input/keyboard.ts';
import { listenToPointer } from './input/mouse.ts';
import { Friends } from './online/friends.ts';
import { listenToFriends } from './online/listen.ts';
import { paintGrain } from './page/grain.ts';
import { listenToMenus } from './screens/listen.ts';
import { listenToReports } from './telemetry/listen.ts';
import { startTelemetry, titleIsUp, workerFailed } from './telemetry/start.ts';

// The start of the game page: makes the game, listens to the player and runs the loop.
declare global {
  interface Window {
    /** For scripts and the console: the running game. */
    game: Game;
  }
}

startTelemetry(() => window.game);
warm(2, workerFailed); // sculpt the dinosaurs in the background while the menu is up
paintGrain();

const game = new Game();
game.friends = new Friends(game);
window.game = game;

listenToMenus(game);
listenToFriends(game);
listenToPointer(game);
listenToKeys(game);
listenToChat(game);
listenToReports(game);

// the browser may close a page that is out of sight without another word
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.save(true);
  }
});
addEventListener('pagehide', () => game.save(true));
addEventListener('resize', () => game.resize());

game.resize();
game.go({ at: 'title' });
titleIsUp();
runLoop(game);
