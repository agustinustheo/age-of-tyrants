import type { Ad } from '@tyrants/net/relay';
import { expect, test } from 'vitest';
import {
  Allowance,
  Bucket,
  Buckets,
  EMPTY,
  entry,
  type Guest,
  home,
  LONGEST,
  mayOpen,
  PLACES,
  readOrigins,
  readPublicUrl,
  Room,
  samePass,
  sameSite,
  tooLong,
  WATCHERS,
  whole,
  yes,
} from '../src/index.ts';

const guest = (id: string, watches = false): Guest => ({
  id,
  secret: `secret of ${id}`,
  watches,
});
const ad = (now: Ad['now'] = 'open'): Ad => ({ host: 'Ana', map: 'river', n: 2, now });

test('a room says who may come in', () => {
  const r = new Room<Guest>('ABCDE');
  expect(r.how()).toBe('away');
  expect(r.how({ back: true })).toBe('open');
  const [a, b] = [guest('a'), guest('b')];
  r.guests.add(a).add(b);
  expect(r.how()).toBe('open');
  expect(r.tell(a, ad('begun'))).toBe(true);
  expect(r.how()).toBe('begun');
  expect(r.how({ back: true })).toBe('open');
  for (let i = r.guests.size; i < PLACES; i++) {
    r.guests.add(guest(`${i}`));
  }
  expect(r.how({ back: true })).toBe('full');
});

test('only its host says how a room is, until the host goes', () => {
  const r = new Room<Guest>('ABCDE');
  const [a, b] = [guest('a'), guest('b')];
  r.guests.add(a).add(b);
  r.tell(a, ad());
  expect(r.listed).toEqual({ code: 'ABCDE', ...ad() });
  expect(r.tell(b, ad('full'))).toBe(false);
  r.leave(a);
  expect(r.listed).toBeNull();
  expect(r.tell(b, ad('full'))).toBe(true);
  expect(r.listed).toBeNull();
  expect(r.present).toEqual({ p: ['b'] });
});

test('those who watch take no place, and nothing is theirs to say', () => {
  const r = new Room<Guest>('ABCDE', 1000);
  expect(r.how({ watch: true })).toBe('away');
  const players = Array.from({ length: PLACES }, (_, i) => guest(`p${i}`));
  players.forEach((g) => r.guests.add(g));
  r.tell(players[0], ad('begun'));
  const viewers = Array.from({ length: WATCHERS }, (_, i) => guest(`w${i}`, true));
  for (const g of viewers) {
    expect(r.how({ watch: true })).toBe('open');
    r.guests.add(g);
  }
  expect(r.how({ watch: true })).toBe('crowded');
  expect(r.how({ back: true })).toBe('full');
  r.leave(players[11]);
  expect(r.how({ back: true })).toBe('open');
  // only the host hears them, and the host can speak to some
  expect(r.hearers(viewers[0])).toEqual([players[0]]);
  expect(r.hearers(players[0])).toHaveLength(PLACES - 2 + WATCHERS);
  expect(r.hearers(players[0], ['w1', 'p0', 'nobody'])).toEqual([viewers[1]]);
  expect(r.tell(viewers[0], ad())).toBe(false);
  expect(r.present.w).toEqual(viewers.map((g) => g.id));
  r.leave(players[0]);
  expect(r.hearers(viewers[0])).toEqual([]);
  expect(r.tell(viewers[0], ad())).toBe(false);
  // they do not keep the room
  players.forEach((g) => r.leave(g));
  expect(r.deserted(Date.now() + EMPTY + 1000)).toBe(true);
  expect(r.how({ watch: true })).toBe('away');
});

test('someone who comes back is known by the secret, not by the id', () => {
  const r = new Room<Guest>('ABCDE');
  const a = guest('a');
  r.guests.add(a);
  expect(r.before('a')).toEqual([]);
  expect(r.before(undefined)).toEqual([]);
  expect(r.before(a.secret)).toEqual([a]);
});

test('an empty room waits a while', () => {
  const r = new Room<Guest>('ABCDE', 1000);
  expect(r.deserted(1000 + EMPTY)).toBe(false);
  expect(r.deserted(1001 + EMPTY)).toBe(true);
  r.guests.add(guest('a'));
  expect(r.deserted(1001 + EMPTY)).toBe(false);
});

test('a code never opens a room, only a real pass brings one back', () => {
  const no = { over: false, back: false, pass: false };
  expect(entry(null, no)).toBe('missing');
  expect(entry(null, { ...no, back: true })).toBe('missing');
  expect(entry(null, { ...no, over: true })).toBe('over');
  expect(entry(null, { ...no, over: true, pass: true })).toBe('again');
  expect(entry(null, { ...no, over: true, pass: true, watch: true })).toBe('away');
  expect(entry(null, { ...no, watch: true })).toBe('missing');
  expect(entry(new Room<Guest>('ABCDE'), { ...no, back: true })).toBe('open');
  expect(mayOpen({ rooms: 3, most: 3, again: false })).toBe('busy');
  expect(mayOpen({ rooms: 2, most: 3, again: false })).toBeNull();
  expect(samePass('abc', 'abc')).toBe(true);
  expect(samePass('abc', 'abd')).toBe(false);
  expect(samePass('abc', 'abcd')).toBe(false);
  expect(samePass('', 'a')).toBe(false);
});

test('a bucket goes on where it was', () => {
  const b = new Bucket(2, 1 / 3600);
  expect([b.take(), b.take(), b.take()]).toEqual([true, true, false]);
  expect(new Bucket(2, 1 / 3600, b.state).empty).toBe(true);
  expect(new Bucket(2, 1, { left: 0, at: Date.now() - 5000 }).full).toBe(true);
  const all = new Buckets(1, 1 / 3600);
  expect(all.of('a').take()).toBe(true);
  all.of('b');
  all.sweep();
  expect(all.of('a').take()).toBe(false);
  expect(all.of('b').take()).toBe(true);
  const capped = new Buckets(1, 1 / 3600, 2);
  ['k1', 'k2', 'k3'].forEach((k) => capped.of(k).take());
  expect(['k2', 'k3', 'k1'].map((k) => capped.of(k).empty)).toEqual([true, true, false]);
});

test('what one connection may send', () => {
  const a = new Allowance();
  const said = Array.from({ length: 3000 }, () => a.take(10));
  expect(said.slice(0, 400).every((x) => x === 'fine')).toBe(true);
  expect(said[1000]).toBe('drop');
  expect(said.at(-1)).toBe('flood');
  expect(tooLong('x'.repeat(LONGEST))).toBe(false);
  expect(tooLong('x'.repeat(LONGEST + 1))).toBe(true);
  expect(tooLong('é'.repeat(LONGEST / 2 + 1))).toBe(true);
});

test('who is asking', () => {
  expect(sameSite(undefined, ['a.example'], [])).toBe(true);
  expect(sameSite('https://a.example', ['a.example'], [])).toBe(true);
  expect(sameSite('https://b.example', ['a.example'], [])).toBe(false);
  expect(sameSite('null', ['a.example'], [])).toBe(false);
  expect(sameSite('file://', [''], [])).toBe(false);
  expect(sameSite('https://b.example', ['a.example'], ['https://b.example'])).toBe(true);
  expect(sameSite('https://b.example', [], ['*'])).toBe(true);
  expect(home('::ffff:1.2.3.4')).toBe('1.2.3.4');
  expect(home('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2');
  expect(home('2001:0DB8:0001:0002:0003:0004:0005:0006')).toBe('2001:db8:1:2');
  expect(home('2001:db8::1')).toBe('2001:db8:0:0');
});

test('settings', () => {
  expect(whole({ N: ' 7 ' }, 'N', 1, 0, 9)).toBe(7);
  expect(whole({}, 'N', 1, 0, 9)).toBe(1);
  expect(() => whole({ N: '10' }, 'N', 1, 0, 9)).toThrow('N must be');
  expect(yes({ Y: 'No' }, 'Y', true)).toBe(false);
  expect(() => yes({ Y: 'perhaps' }, 'Y', true)).toThrow('Y must be');
  expect(readPublicUrl({ PUBLIC_URL: 'play.example.com' })).toBe('https://play.example.com');
  expect(readPublicUrl({})).toBeNull();
  expect(readOrigins({ ALLOWED_ORIGINS: '*, https://b.example/x' })).toEqual([
    '*',
    'https://b.example',
  ]);
  expect(() => readOrigins({ ALLOWED_ORIGINS: 'example.com' })).toThrow('ALLOWED_ORIGINS');
});
