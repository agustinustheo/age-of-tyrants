import { readFileSync } from 'node:fs';
import { World } from '@tyrants/sim';
import { beforeEach, expect, test, vi } from 'vitest';
import {
  readBattle,
  readName,
  readOptions,
  readSeat,
  readSharing,
  readVolume,
  readWheel,
  removeBattle,
  writeBattle,
  writeName,
  writeOptions,
  writeSeat,
  writeSharing,
  writeVolume,
  writeWheel,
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
    foes: 3,
    diff: 'hard',
    start: 'tyrant',
    teams: 'ally',
    speed: 2,
  });
});

test('without settings, or with broken ones, the usual choices stand', () => {
  const usual = { faction: 'iron', map: 'plains', foes: 1, diff: 'easy', speed: 1.5 };
  expect(readOptions()).toMatchObject(usual);
  local.setItem('tyrants.opt', '{broken');
  expect(readOptions()).toMatchObject(usual);
  expect(readVolume()).toEqual({ fx: 0.7, music: 0.45 });
});

test('a battle saved by the JavaScript game is found and opens', () => {
  const fixture = '../../../packages/sim/test/fixtures/old-save.json';
  local.setItem('tyrants.save', readFileSync(new URL(fixture, import.meta.url), 'utf8'));
  const s = readBattle();
  expect(s).not.toBeNull();
  const w = s && new World(s.cfg, s);
  expect(w?.time).toBeCloseTo(450, 0);
  expect(w?.units.length).toBeGreaterThan(50);
});

test('everything keeps the name it has always had', () => {
  const options = readOptions();
  writeOptions(options);
  writeVolume({ fx: 0.2, music: 0 });
  writeWheel(true);
  writeName('  Ada  ');
  const seat = { code: 'k7mpq', key: 'secret', t: Date.now() };
  writeSeat(seat);
  const w = new World({ map: 'plains', size: 80, seed: 1, players: [] });
  writeBattle({ ...w.save(), cam: [3, 4] });
  expect([...local.kept.keys()].toSorted()).toEqual([
    'tyrants.name',
    'tyrants.opt',
    'tyrants.save',
    'tyrants.seat',
    'tyrants.vol',
    'tyrants.wheel',
  ]);
  expect([...session.kept.keys()]).toEqual(['tyrants.seat']);
  expect(readVolume()).toEqual({ fx: 0.2, music: 0 });
  expect(readWheel()).toBe(true);
  expect(readName()).toBe('Ada');
  expect(readSeat()).toEqual(seat);
  expect(readBattle()?.cam).toEqual([3, 4]);
  removeBattle();
  expect(readBattle()).toBeNull();
});

test('a seat is offered for three hours', () => {
  writeSeat({ code: 'k7mpq', key: 'secret', t: Date.now() - 4 * 3600e3 });
  expect(readSeat()).toBeNull();
});

test('a browser that blocks storage does not stop the game', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(readOptions().faction).toBe('iron');
  expect(readBattle()).toBeNull();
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
