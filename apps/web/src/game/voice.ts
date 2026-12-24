// How a unit answers when it is chosen or sent somewhere.
import type { Entity, UnitId } from '@tyrants/sim';
import { UNITS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Battle } from './game.ts';

const ROARS: readonly UnitId[] = [
  'tyrantRider',
  'boneTyrant',
  'riverReaper',
  'siegeWarden',
  'marshRanger',
  'powderback',
  'breacher',
  'spinethrower',
];

export function voice(g: Battle, e: Entity, chosen = false): void {
  const pan = (g.v.screen(e.x, 0, e.z)[0] / innerWidth) * 1.4 - 0.7;
  if (e.k !== 'u') {
    if (chosen) {
      play('click');
    }
    return;
  }
  const d = UNITS[e.type];
  if (d.domain === 'air') {
    play('ptero', pan);
  } else if (ROARS.includes(e.type)) {
    play('roar', pan, d.r > 0.9 ? 1.5 : 1);
  } else if (d.cat === 'cavalry' || e.type === 'duneRunner' || d.cat === 'animal') {
    play('raptor', pan);
  } else if (e.owner === g.me) {
    play(
      d.cat === 'villager' || d.cat === 'ship' ? 'wood' : d.cat === 'monk' ? 'chant' : 'steel',
      pan,
    );
  }
}
