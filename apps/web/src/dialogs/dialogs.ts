// The boxes that open on top of everything else. Each makes its own HTML.
import type { Game } from '../game/game.ts';
import { endDialog } from './end.ts';
import { helpDialog } from './help.ts';
import { menuDialog } from './menu.ts';
import { reportDialog } from './report.ts';
import { treeDialog } from './tree.ts';
import { troubleDialog } from './trouble.ts';

export type DialogName = 'menu' | 'help' | 'tree' | 'over' | 'report' | 'trouble';

export const DIALOGS: Record<DialogName, (g: Game) => string> = {
  menu: menuDialog,
  help: helpDialog,
  tree: treeDialog,
  over: endDialog,
  report: reportDialog,
  trouble: troubleDialog,
};
