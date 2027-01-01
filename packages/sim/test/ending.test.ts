// How a battle ends: every mix of what three players can have come to, put before the rules of the real game. The model
// of the same is spec/Battle.tla.
import { expect, test } from 'vitest';
import { canGoOn } from '../src/beaten.ts';
import { World } from '../src/index.ts';
import { everySecond } from '../src/step.ts';

const SITUATIONS = ['stuck', 'few', 'early', 'town', 'wonder', 'resigns'] as const;
type Situation = (typeof SITUATIONS)[number];

function battle(teams: readonly number[], computers: readonly number[] = []): World {
  return new World({
    map: 'plains',
    size: 120,
    seed: 5,
    start: 'high',
    players: teams.map((team, i) => ({
      name: `p${i + 1}`,
      faction: 'iron',
      color: '#fff',
      team,
      ai: computers.includes(i + 1) ? 'normal' : null,
    })),
  });
}

/** Takes everything from a player but what the situation says. */
function put(w: World, id: number, s: Situation): void {
  const p = w.players[id];
  const at = w.map.starts[id - 1];
  const [x, z] = [Math.floor(at.x), Math.floor(at.z)];
  w.exec(id, ['destroy', [...w.units, ...w.blds].filter((e) => e.owner === id).map((e) => e.id)]);
  p.age = s === 'early' ? 1 : 3;
  Object.assign(p.res, { f: 900, w: 900, g: 900, s: 900 });
  w.addBuilding('tower', id, x + 5, z, true);
  w.addBuilding('mining', id, x + 8, z, true);
  if (s === 'few') {
    w.addUnit('militia', id, at.x, at.z);
  } else if (s !== 'stuck') {
    w.addUnit('villager', id, at.x, at.z);
    if (s !== 'early') {
      w.addBuilding(s === 'wonder' ? 'wonder' : 'tc', id, x - 5, z, true);
    }
  }
}

test.each([
  ['everyone for themselves', [1, 2, 3], []],
  ['one against two', [1, 2, 2], []],
  ['two against a computer', [1, 1, 2], [3]],
] as const)('%s: whatever happens in one second, it ends as it should', (_, teams, computers) => {
  const wrong: string[] = [];
  let ended = 0;
  for (let n = 0; n < SITUATIONS.length ** 3; n++) {
    const mix = [0, 1, 2].map((i) => SITUATIONS[Math.floor(n / 6 ** i) % 6]);
    const w = battle(teams, computers);
    mix.forEach((s, i) => put(w, i + 1, s));
    w.units = w.units.filter((u) => !u.dead);
    mix.forEach((s, i) => s === 'resigns' && w.exec(i + 1, ['resign']));
    w.units = w.units.filter((u) => !u.dead);
    const people = w.players.filter((p) => p.id && !p.dead);
    const could = people.filter((p) => canGoOn(w, p));
    everySecond(w);

    const left = w.players.filter((p) => p.id && !p.dead);
    const sides = new Set(left.map((p) => p.team));
    const says = (ok: boolean, what: string) => ok || wrong.push(`${mix.join()}: ${what}`);
    says(left.length > 0, 'nobody is left');
    says(!!w.over === (sides.size === 1), 'over when one side is left, and only then');
    says(!w.over || sides.has(w.over.team), 'the winner is still there');
    says(!!w.over || left.every((p) => canGoOn(w, p)), 'somebody hangs on without hope');
    const grows = left.some((p) => ['town', 'wonder'].includes(mix[p.id - 1]));
    says(
      !!w.standoff === (!w.over && !grows),
      'a countdown runs when nobody can grow, and only then',
    );
    // a side falls with somebody who could go on only for want of a town, or as a computer
    for (const p of could.filter((p) => p.dead)) {
      const s = mix[p.id - 1];
      says(s === 'early' || (s === 'few' && !!w.cfg.players[p.id - 1].ai), `${p.name} was robbed`);
    }
    ended += w.over ? 1 : 0;
  }
  expect(wrong).toEqual([]);
  expect(ended).toBeGreaterThan(20);
});

test('when both resign in the same second, the one who was slower wins', () => {
  const w = battle([1, 2]);
  w.exec(1, ['resign']);
  w.step();
  w.exec(2, ['resign']);
  for (let i = 0; i < 40; i++) {
    w.step();
  }
  expect(w.over).toMatchObject({ team: 2, why: 'conquest' });
});

test('who loses the connection does not lose the battle with it', () => {
  const w = battle([1, 2]);
  put(w, 2, 'few');
  w.execUntrusted(0, ['ai', 2, 1]);
  expect(w.players[2].aiLevel).toBe('normal');
  for (let i = 0; i < 40; i++) {
    w.step();
  }
  expect(w.players[2].dead).toBe(false);
  expect(w.over).toBeNull();
});
