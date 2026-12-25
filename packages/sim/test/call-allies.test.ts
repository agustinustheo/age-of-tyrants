// A player who is attacked calls their allies: what a call needs, how computer allies answer, and how their soldiers
// come, fight and go home.
import { expect, test } from 'vitest';
import {
  alliesOf,
  CALL_WAIT,
  callWait,
  landFor,
  raidOn,
  readSave,
  World,
  type CallAnswer,
  type DifficultyId,
  type EventOf,
  type MapId,
  type Point,
  type Unit,
  type UnitId,
} from '../src/index.ts';

const CALL = ['call'] as ['call'];
const TICKS = 20;

/** A person, two computers on their side and an enemy who does nothing by themselves. */
function battle(
  map: MapId = 'plains',
  allies: (DifficultyId | null)[] = ['normal'],
  seed = 5,
): World {
  const seats = [null, ...allies, null];
  const w = new World({
    map,
    ...landFor('small', seats.length - 1),
    seed,
    players: seats.map((ai, i) => ({
      name: `P${i + 1}`,
      faction: 'iron',
      color: '#fff',
      ai,
      team: i === seats.length - 1 ? 2 : 1,
    })),
  });
  for (const u of w.units.filter((u) => u.type === 'flanker' || u.type === 'wildRaptor')) {
    w.kill(u);
  }
  w.step();
  w.ev.length = 0;
  return w;
}
const town = (w: World, p: number): Point => w.map.starts[p - 1];
const last = (w: World): number => w.players.length - 1;
const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

function put(w: World, type: UnitId, p: number, n: number, at: Point): Unit[] {
  const us = Array.from({ length: n }, (_, i) =>
    w.addUnit(type, p, at.x + (i % 6) * 0.7 - 2, at.z + 5 + Math.floor(i / 6) * 0.7),
  );
  w.hash();
  return us;
}
/** Enemies stand in the town of this player and have just struck. */
function raid(w: World, p = 1, n = 4, type: UnitId = 'militia'): Unit[] {
  const at = town(w, p);
  const us = put(w, type, last(w), n, { x: at.x + 5, z: at.z });
  strike(w, p);
  return us;
}
function strike(w: World, p: number): void {
  const at = town(w, p);
  const b = w.blds.find((b) => b.owner === p && far(b, at) < 6);
  if (b) {
    b.lastHit = w.tick;
  }
}
function run(w: World, s: number, until?: () => unknown): boolean {
  for (let i = 0; i < s * TICKS; i++) {
    w.step();
    w.ev.length = 0;
    if (until?.()) {
      return true;
    }
  }
  return false;
}
/** The call of player p, and what the allies say to it. */
function call(w: World, p = 1): CallAnswer[] {
  expect(w.exec(p, CALL)).toBeNull();
  const e = w.ev.filter((e): e is EventOf<'call'> => e.t === 'call').at(-1);
  expect(e?.p).toBe(p);
  return e?.answers ?? [];
}
const aidOf = (w: World, p = 2) => w.players[p].ai?.aid?.[0];
const copy = (w: World): World => {
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(readSave(save)).toBe(save);
  return new World(save.cfg, save);
};

test('who has no ally cannot call', () => {
  const w = battle('plains', []);
  raid(w);
  expect(alliesOf(w, w.players[1])).toEqual([]);
  expect(w.exec(1, CALL)).toBe('Unavailable');
  expect(w.players[1].called).toBeUndefined();
});

test('a call needs an attack, and without one no wait begins', () => {
  const w = battle();
  put(w, 'militia', 2, 12, town(w, 2));
  expect(w.exec(1, CALL)).toBe('Nobody is attacking your land.');
  // wild animals are no attack
  const at = town(w, 1);
  put(w, 'wildRaptor', 0, 3, at);
  strike(w, 1);
  expect(w.exec(1, CALL)).toBe('Nobody is attacking your land.');
  // nor is an enemy who only stands there
  const [scout] = put(w, 'flanker', last(w), 1, at);
  run(w, 11);
  for (const e of [...w.units, ...w.blds]) {
    e.lastHit = undefined;
  }
  w.players[1].struck = undefined;
  expect(raidOn(w, w.players[1])).toBeNull();
  expect(w.players[1].called).toBeUndefined();
  if (!scout.dead) {
    strike(w, 1);
    expect(w.exec(1, CALL)).toBeNull();
  }
});

test('an attack is not forgotten when the one who was struck dies, nor by saving', () => {
  const w = battle();
  put(w, 'militia', 2, 12, town(w, 2));
  const at = { x: town(w, 1).x + 9, z: town(w, 1).z };
  const [lone] = put(w, 'villager', 1, 1, at);
  const foes = put(w, 'militia', 3, 4, at);
  w.moveGroup(foes, lone.x, lone.z, 'amove');
  expect(run(w, 10, () => lone.dead)).toBe(true);
  for (const e of [...w.units, ...w.blds]) {
    e.lastHit = undefined;
  }
  expect(raidOn(w, w.players[1])).not.toBeNull();
  expect(copy(w).exec(1, CALL)).toBeNull();
  // the others have no use for it
  const alone = battle('plains', []);
  const victim = put(alone, 'villager', 1, 1, town(alone, 1))[0];
  const killer = put(alone, 'militia', 2, 3, town(alone, 1));
  alone.moveGroup(killer, victim.x, victim.z, 'amove');
  expect(run(alone, 10, () => victim.lastHit)).toBe(true);
  expect('struck' in JSON.parse(JSON.stringify(alone.save())).players[1]).toBe(false);
});

test('whoever attacks an enemy town is not attacked', () => {
  const w = battle();
  const us = put(w, 'militia', 1, 5, town(w, 3));
  put(w, 'militia', 3, 5, town(w, 3));
  us[0].lastHit = w.tick;
  expect(raidOn(w, w.players[1])).toBeNull();
  expect(w.exec(1, CALL)).toBe('Nobody is attacking your land.');
});

test('help goes to the largest attack, whatever the order says', () => {
  const w = battle();
  put(w, 'militia', 2, 12, town(w, 2));
  const at = town(w, 1);
  raid(w, 1, 6);
  const [lone] = put(w, 'villager', 1, 1, { x: at.x - 11, z: at.z - 14 });
  put(w, 'militia', 3, 1, { x: at.x - 11, z: at.z - 14 });
  lone.lastHit = w.tick;
  expect(w.execUntrusted(1, ['call', 3, 4, { x: 1 }], true)).toBeNull();
  expect(w.players[1].called).toBeUndefined();
  expect(w.execUntrusted(1, ['call', 3, 4, { x: 1 }])).toBeNull();
  const aid = aidOf(w);
  expect(aid && far(aid, at)).toBeLessThan(8);
});

test('the next call has to wait 40 seconds, through saving and loading', () => {
  let w = battle();
  put(w, 'militia', 2, 12, town(w, 2));
  raid(w);
  expect(callWait(w, w.players[1])).toBe(0);
  call(w);
  expect(callWait(w, w.players[1])).toBe(CALL_WAIT);
  expect(w.exec(1, CALL)).toBe('You can call again in 40 seconds.');
  run(w, 15);
  w = copy(w);
  expect(callWait(w, w.players[1])).toBeCloseTo(25);
  run(w, 24.1);
  strike(w, 1);
  expect(w.exec(1, CALL)).toBe('You can call again in 1 second.');
  w.reload(JSON.parse(JSON.stringify(w.save())));
  run(w, 0.9);
  strike(w, 1);
  raid(w);
  expect(w.exec(1, CALL)).toBeNull();
});

test('a battle without a call is saved as before, and a wait that cannot be true is not believed', () => {
  const w = battle();
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(save.players.some((p: object) => 'called' in p)).toBe(false);
  expect('aid' in save.players[2].ai).toBe(false);
  save.players[1].called = 1e9;
  expect(readSave(save)).toBe(save);
  const late = new World(save.cfg, save);
  expect(callWait(late, late.players[1])).toBe(CALL_WAIT);
  save.players[1].called = 'soon';
  expect(readSave(save)).toBe('damaged');
  save.players[1].called = 3;
  const aid = { to: 1, ids: [5], x: 3, z: 4, step: 'go', seen: 1, until: 9 };
  save.players[2].ai.aid = [aid];
  expect(readSave(save)).toBe(save);
  // nobody has that number any more
  new World(save.cfg, save).step();
  save.players[2].ai.aid = [{ ...aid, ids: 'all' }];
  expect(readSave(save)).toBe('damaged');
  save.players[2].ai.aid = [{ ...aid, step: 'dig' }];
  expect(readSave(save)).toBe('newer');
});

test('a computer ally sends a part, keeps a guard, wins the fight and takes everyone home', () => {
  const w = battle();
  const army = put(w, 'militia', 2, 20, town(w, 2));
  const foes = raid(w, 1, 4);
  const [a] = call(w);
  expect(a).toEqual({ p: 2, n: 9 });
  const ids = aidOf(w)?.ids ?? [];
  expect(ids).toHaveLength(9);
  const sent = army.filter((u) => ids.includes(u.id));
  const guard = army.filter((u) => !ids.includes(u.id));
  const there = run(w, 150, () => sent.some((u) => far(u, town(w, 1)) < 14));
  expect(there).toBe(true);
  expect(guard.every((u) => u.dead || far(u, town(w, 2)) < 30)).toBe(true);
  expect(run(w, 90, () => foes.every((u) => u.dead))).toBe(true);
  // they leave soon after, and are the ally's own again
  expect(run(w, 20, () => aidOf(w)?.step === 'home')).toBe(true);
  expect(run(w, 200, () => !aidOf(w))).toBe(true);
  expect(w.players[2].ai?.aid).toBeUndefined();
  const alive = sent.filter((u) => !u.dead);
  expect(alive.length).toBeGreaterThan(5);
  expect(alive.every((u) => far(u, town(w, 2)) < 20)).toBe(true);
});

test('weaker levels send less, and more come against more', () => {
  const sends = (level: DifficultyId, army: number, foes: number) => {
    const w = battle('plains', [level]);
    put(w, 'militia', 2, army, town(w, 2));
    raid(w, 1, foes);
    return call(w)[0].n;
  };
  expect(sends('easy', 12, 5)).toBe(6);
  expect(sends('normal', 12, 5)).toBe(7);
  // too few to change anything stay at home
  expect(sends('normal', 12, 20)).toBe(0);
  expect(sends('hard', 40, 2)).toBe(6);
  expect(sends('hard', 40, 9)).toBe(17);
});

test('an ally says no when it is attacked itself or has hardly any army', () => {
  const w = battle('plains', ['normal', 'normal', 'normal']);
  put(w, 'militia', 2, 10, town(w, 2));
  raid(w, 2, 12);
  put(w, 'militia', 3, 3, town(w, 3));
  put(w, 'militia', 4, 10, town(w, 4));
  raid(w, 1);
  expect(call(w)).toEqual([
    { p: 2, n: 0, why: 'attacked' },
    { p: 3, n: 0, why: 'few' },
    { p: 4, n: 6 },
  ]);
  expect(aidOf(w, 2) ?? aidOf(w, 3)).toBeUndefined();
});

test('one enemy at the gates of an ally does not keep a large army at home', () => {
  const w = battle();
  put(w, 'militia', 2, 20, town(w, 2));
  raid(w, 2, 1);
  raid(w, 1);
  expect(call(w)[0].n).toBeGreaterThan(5);
});

test('on Isles only those come who can cross the sea', () => {
  const sends = (type: UnitId, n = 12) => {
    const w = battle('isles');
    const sea = w.nav.nearest(town(w, 2).x, town(w, 2).z, 1, 0, -1, 40);
    const at =
      type === 'galley' && sea ? { x: sea[0], z: sea[1] } : { x: town(w, 2).x, z: town(w, 2).z };
    const us =
      type === 'galley'
        ? Array.from({ length: n }, () => w.addUnit(type, 2, at.x, at.z))
        : put(w, type, 2, n, at);
    w.hash();
    if (type === 'galley') {
      // galleys raid the shore, and galleys answer
      const shore = w.nav.nearest(town(w, 1).x, town(w, 1).z, 1, 0, -1, 40) ?? [0, 0];
      const boat = w.addUnit('fishingShip', 1, ...shore);
      w.addUnit('galley', 3, shore[0], shore[1]);
      w.hash();
      boat.lastHit = w.tick;
    } else {
      raid(w);
    }
    return { w, us, answer: call(w)[0] };
  };
  expect(sends('militia').answer).toEqual({ p: 2, n: 0, why: 'way' });
  for (const type of ['skylancer', 'marshRanger', 'galley'] as const) {
    const { w, us, answer } = sends(type);
    // against the one galley fewer are enough
    expect(answer.n, type).toBe(type === 'galley' ? 6 : 7);
    const ids = aidOf(w)?.ids ?? [];
    const sent = us.filter((u) => ids.includes(u.id));
    const goal = { x: aidOf(w)?.x ?? 0, z: aidOf(w)?.z ?? 0 };
    expect(
      run(w, 150, () => {
        // the attack goes on until they are there
        for (const u of w.units.filter((u) => u.owner === 3 || u.type === 'fishingShip')) {
          u.hp = u.max;
        }
        return sent.some((u) => far(u, goal) < 14);
      }),
      `${type} arrive`,
    ).toBe(true);
    expect(
      run(w, 400, () => !aidOf(w)),
      `${type} are done`,
    ).toBe(true);
  }
});

test('a ship is home where it cannot sail any nearer', () => {
  const w = battle('fjord', ['normal'], 6);
  const [here, home] = [town(w, 1), town(w, 2)].map((at) => {
    const [x, z] = w.nav.nearest(at.x, at.z, 1, 0, -1, 40) ?? [0, 0];
    return { x, z };
  });
  // the town is inland, too far for the rule that holds for soldiers
  expect(far(home, town(w, 2))).toBeGreaterThan(14);
  const ship = w.addUnit('galley', 2, here.x, here.z);
  w.hash();
  const { ai } = w.players[2];
  expect(ai).toBeTruthy();
  if (ai) {
    // nobody has been there for a while, so it turns back
    ai.aid = [{ ...here, to: 1, ids: [ship.id], step: 'stay', seen: w.time - 99, until: 9999 }];
  }
  // it has other work for its hands too, so this takes a moment
  expect(run(w, 8, () => aidOf(w)?.step === 'home')).toBe(true);
  expect(run(w, 60, () => !aidOf(w))).toBe(true);
  expect(far(ship, home)).toBeLessThan(far(here, home) / 2);
});

test('soldiers on the march turn round, those in a fight do not', () => {
  const w = battle();
  const army = put(w, 'militia', 2, 16, town(w, 2));
  const { ai } = w.players[2];
  expect(ai).toBeTruthy();
  if (!ai) {
    return;
  }
  Object.assign(ai, { attack: 1, start: 16, foe: 3, wave: 1 });
  const part = (a: number, b: number) => a + (b - a) * 0.65;
  const half = { x: part(town(w, 2).x, town(w, 3).x), z: part(town(w, 2).z, town(w, 3).z) };
  for (const u of army) {
    u.x = u.px = half.x + (u.id % 4) * 0.5;
    u.z = u.pz = half.z;
  }
  w.moveGroup(army, town(w, 3).x, town(w, 3).z, 'amove');
  const enemy = put(w, 'militia', 3, 1, half)[0];
  for (const u of army.slice(0, 6)) {
    u.tgt = enemy.id;
  }
  raid(w);
  const [a] = call(w);
  expect(a.n).toBe(5);
  const ids = aidOf(w)?.ids ?? [];
  expect(army.slice(0, 6).some((u) => ids.includes(u.id))).toBe(false);
  expect(ai.attack).toBe(1);
  expect(ai.start).toBe(11);
  for (const u of army) {
    u.tgt = enemy.id;
  }
  delete ai.aid;
  w.players[1].called = undefined;
  expect(call(w)).toEqual([{ p: 2, n: 0, why: 'away' }]);
});

test('a second call brings more, and says so when all who can come are there', () => {
  const w = battle();
  put(w, 'militia', 2, 24, town(w, 2));
  raid(w, 1, 2);
  expect(call(w)).toEqual([{ p: 2, n: 6 }]);
  w.players[1].called = undefined;
  raid(w, 1, 6);
  expect(call(w)).toEqual([{ p: 2, n: 9, had: 6 }]);
  w.players[1].called = undefined;
  expect(call(w)).toEqual([{ p: 2, n: 0, had: 15 }]);
  expect(w.players[2].ai?.aid).toHaveLength(1);
});

test('two callers get help from the same ally, which never sends more than its share', () => {
  const w = battle('plains', [null, 'normal']);
  put(w, 'militia', 3, 20, town(w, 3));
  raid(w, 1, 4);
  raid(w, 2, 4);
  expect(call(w, 1)).toEqual([{ p: 3, n: 9 }]);
  expect(call(w, 2)[0]).toEqual({ p: 3, n: 4 });
  expect(w.exec(1, CALL)).toMatch(/again in 40/);
});

test('people get no orders, and nobody answers for them', () => {
  const w = battle('plains', [null]);
  const us = put(w, 'militia', 2, 12, town(w, 2));
  raid(w);
  expect(call(w)).toEqual([]);
  expect(us.every((u) => !u.ord)).toBe(true);
});

test('a rescue goes on after saving in the middle of it, exactly as it would have', () => {
  const w = battle();
  put(w, 'militia', 2, 20, town(w, 2));
  raid(w);
  call(w);
  for (const s of [5, 25, 30]) {
    run(w, s);
    // both forget their ways, as everybody does in a match when one is repaired
    const again = copy(w);
    w.reload(JSON.parse(JSON.stringify(w.save())));
    run(w, 20);
    run(again, 20);
    expect(again.sum()).toBe(w.sum());
    expect(again.players[2].ai?.aid).toEqual(w.players[2].ai?.aid);
  }
});

test('they go home when the caller is defeated, and vanish with an ally who is', () => {
  const w = battle('plains', ['normal', 'normal']);
  put(w, 'militia', 2, 20, town(w, 2));
  const third = put(w, 'militia', 3, 20, town(w, 3));
  raid(w);
  expect(call(w)).toHaveLength(2);
  run(w, 10);
  w.exec(3, ['resign']);
  expect(third.every((u) => u.dead)).toBe(true);
  run(w, 5);
  w.exec(1, ['resign']);
  expect(run(w, 8, () => (aidOf(w)?.step ?? 'home') === 'home')).toBe(true);
  expect(run(w, 200, () => !aidOf(w))).toBe(true);
  expect(copy(w).players[2].ai?.aid).toBeUndefined();
});

test('the dead and the converted leave the list', () => {
  const w = battle();
  put(w, 'militia', 2, 20, town(w, 2));
  raid(w);
  call(w);
  const [a, b, ...rest] = aidOf(w)?.ids ?? [];
  const [first, second] = [w.getUnit(a), w.getUnit(b)];
  if (first && second) {
    w.kill(first);
    second.owner = 3;
  }
  run(w, 3);
  expect(aidOf(w)?.ids).toEqual(rest);
  for (const i of rest) {
    const u = w.getUnit(i);
    if (u) {
      w.kill(u);
    }
  }
  run(w, 3);
  expect(aidOf(w)).toBeUndefined();
});

test('a seat may change between a person and a computer', () => {
  const w = battle('plains', [null]);
  put(w, 'militia', 2, 20, town(w, 2));
  raid(w);
  expect(call(w)).toEqual([]);
  // the person has gone, and the computer in their seat answers
  w.execUntrusted(0, ['ai', 2, 1]);
  w.players[1].called = undefined;
  strike(w, 1);
  expect(call(w)[0].n).toBe(9);
  const ids = aidOf(w)?.ids ?? [];
  run(w, 5);
  // the person is back and has their soldiers again, wherever they are
  w.execUntrusted(0, ['ai', 2, 0]);
  expect(w.players[2].ai).toBeNull();
  w.exec(2, ['move', ids, town(w, 2).x, town(w, 2).z + 6, 'move']);
  expect(run(w, 60, () => ids.every((i) => far(w.getUnit(i) ?? town(w, 2), town(w, 2)) < 14))).toBe(
    true,
  );
  // and the caller may become a computer while help is on the way
  w.execUntrusted(0, ['ai', 2, 1]);
  w.players[1].called = undefined;
  strike(w, 1);
  raid(w);
  call(w);
  w.execUntrusted(0, ['ai', 1, 1]);
  run(w, 5);
  expect(run(w, 400, () => !aidOf(w))).toBe(true);
});

test('an ally whose own town falls calls its soldiers back', () => {
  const w = battle();
  put(w, 'militia', 2, 12, town(w, 2));
  raid(w);
  expect(call(w)[0].n).toBe(7);
  run(w, 3);
  raid(w, 2, 25);
  expect(run(w, 8, () => (aidOf(w)?.step ?? 'home') === 'home')).toBe(true);
});

test('nobody waits for ever for an enemy they cannot get at', () => {
  const w = battle();
  put(w, 'militia', 2, 20, town(w, 2));
  const foes = raid(w);
  call(w);
  expect(run(w, 150, () => aidOf(w)?.step === 'stay')).toBe(true);
  // only a flyer is left, which militia cannot hit
  for (const u of foes) {
    w.kill(u);
  }
  const [flyer] = put(w, 'skylancer', 3, 1, town(w, 1));
  const stay = () => {
    flyer.hp = flyer.max;
    flyer.x = town(w, 1).x + 6;
    flyer.z = town(w, 1).z;
    return aidOf(w)?.step === 'home';
  };
  expect(run(w, 60, stay)).toBe(true);
});
