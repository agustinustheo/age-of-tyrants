// What a computer player remembers between two decisions.
import { DIFFICULTY } from '../data/rules.ts';
import type { Player, Point } from '../types.ts';

export function aiInit(p: Player, home: Point): void {
  p.ai = {
    home: { x: home.x, z: home.z },
    wave: 0,
    target: DIFFICULTY[p.aiLevel ?? 'normal'].army * 0.6,
    attack: 0,
    threat: null,
    scoutT: 0,
    n: 0,
    foe: 0,
    reach: true,
    cd: {},
  };
}
