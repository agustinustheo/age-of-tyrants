// The boxes that open on top of everything else. Each makes its own HTML.
import type { Game } from '../game/game.ts';
import { endDialog } from './end.ts';
import { helpDialog } from './help.ts';
import { menuDialog } from './menu.ts';
import { saveDialog, savesDialog, unsavedDialog } from '../screens/saves.ts';
import { treeDialog } from './tree.ts';

export type DialogName = 'menu' | 'help' | 'tree' | 'over' | 'save' | 'saves' | 'unsaved';

export const DIALOGS: Record<DialogName, (g: Game) => string> = {
  menu: menuDialog,
  help: helpDialog,
  tree: treeDialog,
  over: endDialog,
  save: saveDialog,
  saves: savesDialog,
  unsaved: unsavedDialog,
};
