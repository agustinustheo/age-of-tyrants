import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { World } from '@tyrants/sim';
import { beforeEach, expect, test, vi } from 'vitest';
import type { Note } from '../src/page/storage.ts';
import { fileName, fileText, readFile } from '../src/saves/file.ts';
import type { SaveInfo } from '../src/saves/record.ts';
import { describe, SaveError } from '../src/saves/record.ts';
import type { Snapshot } from '../src/saves/saves.ts';
import { AUTOSAVES, openBattle, Saves } from '../src/saves/saves.ts';
import type { Shelf } from '../src/saves/shelf.ts';
import { Database, Memory, openShelf, Small } from '../src/saves/shelf.ts';

const OLD = readFileSync(
  new URL('../../../packages/sim/test/fixtures/old-save.json', import.meta.url),
  'utf8',
);

/** Like localStorage, with room for so many characters. */
class Box implements Storage {
  [name: string]: unknown;
  private readonly kept = new Map<string, string>();
  room: number;
  constructor(room = 5e6) {
    this.room = room;
  }
  get length() {
    return this.kept.size;
  }
  key = (i: number) => [...this.kept.keys()][i] ?? null;
  getItem = (k: string) => this.kept.get(k) ?? null;
  removeItem = (k: string) => void this.kept.delete(k);
  clear = () => this.kept.clear();
  setItem(k: string, v: string) {
    const others = [...this.kept].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
    if (others + k.length + v.length > this.room) {
      throw new DOMException('no room', 'QuotaExceededError');
    }
    this.kept.set(k, v);
  }
}

const noteOf = (text: string | null = null): Note & { text: string | null } => ({
  text,
  read() {
    return this.text;
  },
  write(t) {
    this.text = t;
    return true;
  },
});

let old = noteOf();
let leaving = noteOf();
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', new Box());
  old = noteOf();
  leaving = noteOf();
});

/** A visit to the page. */
async function visit(shelf?: Shelf): Promise<Saves> {
  const s = new Saves({ old, leaving }, () => 'data:image/jpeg;base64,map');
  await s.open(shelf ? async () => shelf : openShelf);
  return s;
}

const first = openBattle(OLD);
/** A battle after so many seconds. */
const at = (seconds: number, battle = 'one'): Snapshot => ({
  battle,
  text: JSON.stringify({ ...first.stored, time: seconds }),
  about: { ...describe(first.world), time: seconds },
  picture: 'p',
});
const times = (s: Saves, kind = 'auto') =>
  s.list.filter((i) => i.kind === kind).map((i) => i.about?.time);
const why = (e: unknown) => (e instanceof SaveError ? e.why : e);
const text = (s: SaveInfo) => `${s.kind} ${s.name}`;

test.each([
  ['the database', () => new Database()],
  ['localStorage', () => new Small(new Box())],
  ['memory', () => new Memory()],
])('%s keeps, changes and drops saves', async (_, make) => {
  const shelf = make();
  const info = (id: string, name = id) => ({ id, name }) as SaveInfo;
  await shelf.put(info('a'), 'A');
  await shelf.put(info('b'), 'B');
  await shelf.put(info('b', 'new name'), null);
  expect(await shelf.read('b')).toBe('B');
  expect((await shelf.list()).map((s) => s.name).toSorted()).toEqual(['a', 'new name']);
  await shelf.put(info('c'), 'C', ['a']);
  expect(await shelf.read('a')).toBeNull();
  await shelf.drop(['b', 'nobody']);
  expect((await shelf.list()).map((s) => s.id)).toEqual(['c']);
});

test('a save is there on the next visit, and goes on where it was', async () => {
  const s = await visit();
  await s.byHand(at(450), '  Before the \u202eraid ');
  await s.byHand(at(450), '');
  await s.byHand(at(450), '');
  const again = await visit();
  expect(again.keeping).toBe('database');
  expect(again.list.map((i) => i.name).toSorted()).toEqual([
    'Before the raid',
    'Iron Dominion on The Long River',
    'Iron Dominion on The Long River 2',
  ]);
  const { world } = await again.load(again.list[0].id);
  const plain = openBattle(OLD).world;
  for (let i = 0; i < 100; i++) {
    world.step();
    plain.step();
  }
  expect(world.sum()).toBe(plain.sum());
});

test('autosaves of one battle replace each other, and nothing else', async () => {
  const s = await visit();
  await s.byHand(at(10), 'mine');
  await s.auto(at(50, 'two'));
  for (let t = 45; t <= 1000; t += 45) {
    await s.auto(at(t));
  }
  const one = s.list.filter((i) => i.battle === 'one' && i.kind === 'auto');
  expect(one.length).toBe(AUTOSAVES);
  expect(one[0].about?.time).toBe(990);
  // minutes apart, so that there is something to go back to
  expect(one.map((i) => i.since)).toEqual([945, 765, 585]);
  expect(times(s, 'hand')).toEqual([10]);
  expect(s.list.some((i) => i.battle === 'two')).toBe(true);
});

test('a battle that went back in time does not write over what came later', async () => {
  const s = await visit();
  await s.auto(at(400));
  await s.auto(at(130));
  expect(times(s).toSorted()).toEqual([130, 400]);
  await s.auto(at(150));
  expect(times(s).toSorted()).toEqual([150, 400]);
});

test('a save of its own, for when something went wrong, replaces nothing', async () => {
  const s = await visit();
  await s.auto(at(45));
  await s.auto(at(50), true);
  expect(times(s).toSorted()).toEqual([45, 50]);
});

test('the end of a battle takes its autosaves only', async () => {
  const s = await visit();
  await s.byHand(at(10), 'mine');
  await s.auto(at(45, 'two'));
  void s.auto(at(45)); // still being written
  await s.finish('one');
  expect(s.list.map((i) => `${i.battle} ${i.kind}`).toSorted()).toEqual(['one hand', 'two auto']);
});

test('an autosave with a name is kept', async () => {
  const s = await visit();
  await s.auto(at(45));
  await s.rename(s.list[0].id, 'keep me');
  await s.auto(at(50));
  await s.finish('one');
  expect(s.list.map(text)).toEqual(['hand keep me']);
  await s.rename(s.list[0].id, '   ');
  expect(s.list.map(text)).toEqual(['hand keep me']);
  await s.remove(s.list[0].id);
  expect((await visit()).list).toEqual([]);
});

test('the battle of an older version moves in once', async () => {
  old = noteOf(OLD);
  const s = await visit();
  expect(old.text).toBeNull();
  expect(s.list.length).toBe(1);
  expect(s.list[0]).toMatchObject({
    kind: 'hand',
    when: 1700000000000,
    name: 'Iron Dominion on The Long River',
    about: { map: 'river', faction: 'iron', age: 0 },
  });
  expect(await s.text(s.list[0].id)).toBe(OLD);
  expect((await visit()).list.length).toBe(1);
  // the end of that battle does not take it: it may be the only copy
  await s.finish(s.list[0].battle);
  expect(s.list.length).toBe(1);
});

test('the old copy stays until the new one reads back the same', async () => {
  old = noteOf(OLD);
  const lossy = new Memory();
  lossy.read = async () => 'something else';
  await visit(lossy);
  expect(old.text).toBe(OLD);

  const full = new Memory();
  full.put = () => Promise.reject(new SaveError('full'));
  const s = await visit(full);
  expect(old.text).toBe(OLD);
  expect(s.waiting).toBe('full');

  // next time there is room, and two pages that open together make one save of it
  await visit();
  old.text = OLD;
  expect((await visit()).list.length).toBe(1);
});

test.each([
  ['cut off', OLD.slice(0, 5000), 'damaged'],
  ['of a later format', '{"v":9}', 'newer'],
])('an old battle that is %s is kept but never offered', async (_, kept, fault) => {
  old = noteOf(kept);
  const s = await visit();
  expect(s.list.map((i) => i.fault)).toEqual([fault]);
  expect(s.latest).toBeNull();
  expect(await s.text(s.list[0].id)).toBe(kept);
  expect(old.text).toBeNull();
});

test('what a closing page left behind is found by the next visit', async () => {
  const s = await visit();
  await s.auto(at(45));
  const { put } = Database.prototype;
  Database.prototype.put = () => new Promise(() => {}); // the page closes before this is done
  void s.leaving(at(60));
  Database.prototype.put = put;
  expect(leaving.text).not.toBeNull();
  const next = await visit();
  expect(times(next)).toEqual([60]);
  expect(leaving.text).toBeNull();
  await next.leaving(at(70));
  expect(times(next)).toEqual([70]);
  expect(leaving.text).toBeNull();
});

test('a damaged save says so, is not offered again, and harms no other', async () => {
  const s = await visit();
  await s.byHand(at(10), 'good');
  const bad = await s.byHand(at(20), 'bad');
  bad.when += 1000;
  await new Database().put(bad, 'broken!');
  await s.refresh();
  expect(s.latest?.name).toBe('bad');
  expect(why(await s.load(bad.id).catch((e) => e))).toBe('damaged');
  expect(s.latest?.name).toBe('good');
  expect((await s.load(s.latest?.id ?? '')).info.name).toBe('good');
  expect(why(await s.load('nobody').catch((e) => e))).toBe('gone');
});

test('a damaged save is not offered again in a full browser either', async () => {
  const shelf = new Memory();
  const s = await visit(shelf);
  const bad = await s.byHand(at(20), 'bad');
  await shelf.put(bad, 'broken!');
  shelf.put = () => Promise.reject(new SaveError('full'));
  expect(why(await s.load(bad.id).catch((e) => e))).toBe('damaged');
  expect(s.latest).toBeNull();
});

test('a full browser refuses the new save and keeps the others', async () => {
  const box = new Box(60000);
  const s = await visit(new Small(box));
  await s.byHand(at(10), 'first');
  let refused: unknown = null;
  for (let i = 0; i < 20 && !refused; i++) {
    await s.byHand(at(20), `n${i}`).catch((e) => (refused = e));
  }
  expect(why(refused)).toBe('full');
  const names = s.list.map((i) => i.name);
  expect(names).toContain('first');
  for (const i of s.list) {
    expect((await s.load(i.id)).world).toBeInstanceOf(World);
  }
});

test('without a database it uses localStorage, and moves over when the database is back', async () => {
  const db = indexedDB;
  vi.stubGlobal('indexedDB', undefined);
  const s = await visit();
  expect(s.keeping).toBe('small');
  await s.byHand(at(10), 'small one');
  vi.stubGlobal('indexedDB', db);
  const again = await visit();
  expect(again.keeping).toBe('database');
  expect(again.list.map((i) => i.name)).toEqual(['small one']);
  expect(localStorage.length).toBe(0);
});

test('without any storage it keeps them until the page closes, and says so', async () => {
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('localStorage', undefined);
  const s = await visit();
  expect(s.keeping).toBe('memory');
  await s.byHand(at(10), 'short life');
  expect((await s.load(s.list[0].id)).world.time).toBe(10);
});

test('a file brings a battle to another browser', async () => {
  const s = await visit();
  const info = await s.byHand(at(450), 'Bravo “2”');
  const file = readFile(fileText(info, await s.text(info.id)));
  expect(file).toMatchObject({ name: 'Bravo “2”', when: info.when });
  vi.stubGlobal('indexedDB', new IDBFactory());
  const other = await visit();
  const there = await other.bring(file.text, file.name, file.when);
  expect(there).toMatchObject({ name: 'Bravo “2”', kind: 'hand', about: { time: 450 } });
  expect((await other.load(there.id)).world.sum()).toBe((await s.load(info.id)).world.sum());
  const twice = await other.bring(file.text, file.name, 9e15);
  expect(twice.name).toBe('Iron Dominion on The Long River');
  expect(twice.when).toBeLessThanOrEqual(Date.now());
  // the bare battle, as it was in localStorage
  expect(readFile(OLD)).toEqual({ text: OLD, name: '', when: 1700000000000 });
});

test('a file with anything else in it is refused', async () => {
  const reason = (content: string) => {
    try {
      return readFile(content);
    } catch (e) {
      return why(e);
    }
  };
  expect(reason('hello')).toBe('foreign');
  expect(reason('[1]')).toBe('foreign');
  expect(reason('{"game":"Chess"}')).toBe('foreign');
  expect(reason('{"game":"Age of Tyrants","file":2}')).toBe('newer');
  const s = await visit();
  const bring = (t: string) => s.bring(t, 'x', 0).catch(why);
  expect(await bring(readFile('{"game":"Age of Tyrants","file":1}').text)).toBe('damaged');
  expect(await bring('{"v":3}')).toBe('newer');
  expect(s.list).toEqual([]);
});

test('file names are plain', () => {
  expect(fileName('Émile’s last / stand')).toBe('age-of-tyrants-emile-s-last-stand.json');
  expect(fileName('龍')).toBe('age-of-tyrants-battle.json');
});
