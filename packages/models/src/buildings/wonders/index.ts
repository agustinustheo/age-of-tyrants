// Every faction builds a wonder of its own.
import type { Layout } from '../kit.ts';
import type { Style } from '../styles.ts';
import { emerald } from './emerald.ts';
import { frost } from './frost.ts';
import { iron } from './iron.ts';
import { ivory } from './ivory.ts';
import { jade } from './jade.ts';
import { pale } from './pale.ts';
import { sapphire } from './sapphire.ts';
import { sky } from './sky.ts';

export const WONDERS: Record<Style['kind'], Layout> = {
  spike: iron,
  steep: emerald,
  dome: ivory,
  gothic: pale,
  norse: frost,
  cone: sapphire,
  pagoda: jade,
  copper: sky,
};
