import { beforeEach, expect, test, vi } from 'vitest';
import {
  leavingBattle,
  oldBattle,
  readName,
  readOptions,
  readSeat,
  readSharing,
  readVolume,
  readWheel,
  readWork,
  writeName,
  writeOptions,
  writeSeat,
  writeSharing,
  writeVolume,
  writeWheel,
  writeWork,
} from '../src/page/storage.ts';

class Shelf {
  readonly kept = new Map<string, string>();
  getItem = (k: string) => this.kept.get(k) ?? null;
  setItem = (k: string, v: string) => void this.kept.set(k, v);
  removeItem = (k: string) => void this.kept.delete(k);
}
let local: Shelf;
let session: Shelf;
beforeEach(() => {
  local = new Shelf();
  session = new Shelf();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
});

test('settings of the JavaScript game load: it kept numbers as text', () => {
  local.setItem(
    'tyrants.opt',
    '{"faction":"jade","map":"river","foes":"3","diff":"hard","start":"tyrant","teams":"ally","speed":"2","seed":50000}',
  );
  expect(readOptions()).toMatchObject({
    faction: 'jade',
    map: 'river',
    size: 'standard',
    foes: 3,
    diff: 'hard',
    start: 'tyrant',
    teams: 'even',
    speed: 2,
  });
});

test('the old choices of sides become even teams', () => {
  for (const [kept, now] of [
    ['one', 'even'],
    ['ally', 'even'],
    ['even', 'even'],
    ['ffa', 'ffa'],
  ]) {
    local.setItem('tyrants.opt', JSON.stringify({ foes: 4, teams: kept }));
    expect(readOptions()).toMatchObject({ foes: 4, teams: now });
  }
});

test('without settings, or with broken ones, the usual choices stand', () => {
  const usual = {
    faction: 'iron',
    map: 'plains',
    size: 'standard',
    foes: 1,
    diff: 'easy',
    speed: 1.5,
  };
  expect(readOptions()).toMatchObject(usual);
  local.setItem('tyrants.opt', '{broken');
  expect(readOptions()).toMatchObject(usual);
  expect(readVolume()).toEqual({ fx: 0.7, music: 0.45 });
});

test('a setting this version does not know falls back, and the others stay', () => {
  local.setItem(
    'tyrants.opt',
    '{"faction":"rust","map":"moon","foes":40,"diff":"constructor","start":"late","teams":"two","speed":9}',
  );
  expect(readOptions()).toMatchObject({
    faction: 'iron',
    map: 'plains',
    foes: 1,
    diff: 'easy',
    start: 'standard',
    teams: 'ffa',
    speed: 1.5,
  });
  local.setItem('tyrants.opt', '{"faction":"jade","map":"moon"}');
  expect(readOptions()).toMatchObject({ faction: 'jade', map: 'plains' });
  local.setItem('tyrants.vol', '{"fx":"loud","music":0.2}');
  expect(readVolume()).toEqual({ fx: 0.7, music: 0.2 });
});

test('everything keeps the name it has always had', () => {
  const options = readOptions();
  writeOptions(options);
  writeVolume({ fx: 0.2, music: 0 });
  writeWheel(true);
  writeName('  Ada  ');
  const seat = { code: 'k7mpq', key: 'secret', t: Date.now() };
  writeSeat(seat);
  oldBattle.write('{"v":2}');
  leavingBattle.write('{}');
  expect([...local.kept.keys()].toSorted()).toEqual([
    'tyrants.leaving',
    'tyrants.name',
    'tyrants.opt',
    'tyrants.save',
    'tyrants.seat',
    'tyrants.vol',
    'tyrants.wheel',
  ]);
  expect([...session.kept.keys()]).toEqual(['tyrants.seat']);
  expect(readVolume()).toEqual({ fx: 0.2, music: 0 });
  expect(readWheel(false)).toBe(true);
  expect(readWheel(true)).toBe(true);
  expect(readName()).toBe('Ada');
  expect(readSeat()).toEqual(seat);
  expect(oldBattle.read()).toBe('{"v":2}');
  oldBattle.write(null);
  expect(oldBattle.read()).toBeNull();
});

test('villagers begin as in the last battle, and Balanced the first time', () => {
  expect(readWork()).toBe('balanced');
  writeWork('w');
  expect(readWork()).toBe('w');
  writeWork(null);
  expect(readWork()).toBeNull();
  local.setItem('tyrants.work', '"meat"');
  expect(readWork()).toBe('balanced');
});

test('the wheel is the usual way round, unless someone chose otherwise', () => {
  expect(readWheel(true)).toBe(false);
  writeWheel(false);
  expect(readWheel(false)).toBe(false);
  // older versions had it the wrong way round on a Mac
  local.setItem('tyrants.wheel', 'true');
  expect(readWheel(false)).toBe(true);
  expect(readWheel(true)).toBe(false);
  local.setItem('tyrants.wheel', 'false');
  expect(readWheel(true)).toBe(false);
});

test('a seat is offered for three hours', () => {
  writeSeat({ code: 'k7mpq', key: 'secret', t: Date.now() - 4 * 3600e3 });
  expect(readSeat()).toBeNull();
});

test('a browser that blocks storage does not stop the game', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(readOptions().faction).toBe('iron');
  expect(oldBattle.read()).toBeNull();
  expect(oldBattle.write('{}')).toBe(false);
  expect(writeWheel(true)).toBe(false);
});

test('errors and statistics: the player decides, and otherwise the browser', () => {
  vi.stubGlobal('navigator', {});
  expect(readSharing()).toBe(true);
  vi.stubGlobal('navigator', { doNotTrack: '1' });
  expect(readSharing()).toBe(false);
  vi.stubGlobal('navigator', { globalPrivacyControl: true });
  expect(readSharing()).toBe(false);
  writeSharing(true);
  expect(readSharing()).toBe(true);
  vi.stubGlobal('navigator', {});
  writeSharing(false);
  expect(readSharing()).toBe(false);
});
