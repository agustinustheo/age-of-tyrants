// The panels take the colours of a faction: cloth for the trim, stone for the ground.
import type { FactionId } from '@tyrants/sim';

const STONE: Record<FactionId, string> = {
  iron: '#46423f',
  emerald: '#4c4a35',
  ivory: '#75664d',
  pale: '#3e3f45',
  frost: '#515b62',
  sapphire: '#434d58',
  jade: '#5a4740',
  sky: '#655641',
};
const CLOTH: Record<FactionId, string> = {
  sky: '#a85f12',
  frost: '#2f7ba8',
  jade: '#2d7d5a',
  ivory: '#0f766d',
  iron: '#a32c1e',
  emerald: '#2a7343',
  sapphire: '#2a52a8',
  pale: '#744096',
};

export function theme(f: FactionId): void {
  const s = document.documentElement.style;
  s.setProperty('--cloth', CLOTH[f]);
  s.setProperty('--stone', STONE[f]);
}
