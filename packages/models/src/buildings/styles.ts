import type { FactionId } from '@tyrants/sim';
import { M } from '../shape/channels.ts';

export const STYLES: Record<FactionId, Style> = {
  iron: {
    wall: '#5b5a5e',
    wm: M.STONE,
    base: '#454449',
    trim: '#2b2a2e',
    roof: '#3a3436',
    kind: 'spike',
    wood: '#3f2d22',
    glow: '#ff9a3c',
  },
  emerald: {
    wall: '#7d5a37',
    wm: M.WOOD,
    base: '#6d6654',
    trim: '#4a3420',
    roof: '#5c6b3a',
    kind: 'steep',
    wood: '#5b3e25',
    glow: '#ffc25a',
  },
  ivory: {
    wall: '#e3cd9d',
    wm: M.STONE,
    base: '#cbb07c',
    trim: '#b98f4e',
    roof: '#2fa697',
    kind: 'dome',
    wood: '#7a4f2b',
    glow: '#ffd27a',
  },
  pale: {
    wall: '#4b505b',
    wm: M.STONE,
    base: '#383c45',
    trim: '#23252c',
    roof: '#2b2a36',
    kind: 'gothic',
    wood: '#322a2c',
    glow: '#8dff5a',
  },
  frost: {
    wall: '#6f4a2e',
    wm: M.WOOD,
    base: '#7b7f84',
    trim: '#3b2517',
    roof: '#57452f',
    kind: 'norse',
    wood: '#54351f',
    glow: '#ffb14a',
  },
  sapphire: {
    wall: '#b5ad9b',
    wm: M.STONE,
    base: '#8d8778',
    trim: '#6f6a5f',
    roof: '#35508c',
    kind: 'cone',
    wood: '#5f4128',
    glow: '#ffd27a',
  },
  jade: {
    wall: '#ece3cf',
    wm: M.PLAIN,
    base: '#8b8778',
    trim: '#a03a27',
    roof: '#2f7566',
    kind: 'pagoda',
    wood: '#7d2f20',
    glow: '#ffc65a',
  },
  sky: {
    wall: '#dcbf91',
    wm: M.STONE,
    base: '#b8966a',
    trim: '#8d5a30',
    roof: '#c8692f',
    kind: 'copper',
    wood: '#7a4c2a',
    glow: '#ffcf70',
  },
};

export interface Style {
  wall: string;
  /** Material of the walls. */
  wm: number;
  base: string;
  trim: string;
  roof: string;
  /** Shape of the roofs. */
  kind: 'spike' | 'steep' | 'dome' | 'gothic' | 'norse' | 'cone' | 'pagoda' | 'copper';
  wood: string;
  glow: string;
}
