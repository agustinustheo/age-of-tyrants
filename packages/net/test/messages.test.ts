import { expect, test, vi } from 'vitest';
import {
  fullToday,
  isCode,
  newCode,
  readCode,
  readFromRelay,
  readMessage,
  readToRelay,
  readTurn,
} from '../src/index.ts';
import { addressFor, readAddress } from '../src/messages/relay.ts';

test('messages that make no sense are ignored', () => {
  for (const m of [null, 1, 'x', [], {}, { t: 'x' }, { t: 'T' }, { t: 'T', n: 'a', c: [] }]) {
    expect(readMessage(m)).toBeNull();
  }
  expect(readMessage({ t: 'lob', e: 1, h: 'p1', seats: Array(7).fill({}) })).toBeNull();
  expect(readMessage({ t: 'S', n: 1, to: [2], i: 5, z: 4, d: 'x' })).toBeNull();
  expect(readToRelay('{nonsense')).toBeNull();
  expect(readToRelay('null')).toBeNull();
  expect(readToRelay('[1]')).toBeNull();
  expect(readFromRelay('{')).toBeNull();
});

test('what is out of range falls back to something sensible', () => {
  expect(
    readMessage({
      t: 'lob',
      e: 1,
      h: 'p1',
      map: '__proto__',
      size: 'constructor',
      seed: -4,
      start: 'x',
      speed: 9,
      seats: [{ k: 'h', p: 'p1', g: 'g', n: ' A\u202eB ', f: 'constructor', m: 99, r: 1 }],
    }),
  ).toMatchObject({
    map: 'plains',
    size: 'small',
    seed: 7,
    start: 'standard',
    speed: 1.5,
    begun: false,
    seats: [{ n: 'AB', f: 'iron', m: 1, r: true }],
  });
  expect(readTurn({ n: 3, k: 99, s: 7, c: [[1, 2, 'stop', []], 'x', [1, 2, 3]] })).toEqual({
    t: 'T',
    n: 3,
    k: 4,
    s: 1.5,
    c: [[1, 2, 'stop', []]],
  });
});

test('a battle that runs says what land it is on, and only what can be is believed', () => {
  const read = (more: object) => {
    const m = readMessage({ t: 'lob', e: 1, h: 'p1', seats: [], ...more });
    return m?.t === 'lob' && 'field' in m ? m : null;
  };
  expect(read({ cfg: { size: 98, land: 4 } })).toMatchObject({
    field: { size: 98, land: 4 },
    strange: false,
  });
  expect(read({ cfg: { size: 80 } })?.field).toEqual({ size: 80, land: undefined });
  for (const cfg of [null, true, {}, { size: 1e6 }, { size: '98' }]) {
    expect(read({ cfg })?.field.size).toBeUndefined();
    expect(read({ cfg })?.strange).toBe(false);
  }
  for (const land of [99, '__proto__', []]) {
    expect(read({ cfg: { size: 98, land } })).toMatchObject({ field: { size: 98 }, strange: true });
  }
  expect(read({ size: 'endless' })?.strange).toBe(true);
  expect(read({ map: 'moon' })?.strange).toBe(true);
});

test('codes', () => {
  for (let i = 0; i < 200; i++) {
    const code = newCode();
    expect(isCode(code)).toBe(true);
    expect(readCode(code)).toBe(code);
    expect(readCode(` ${code.toUpperCase().split('').join('-')} `)).toBe(code);
    expect(readCode(`https://x.example/play/?join=${code}&a=b`)).toBe(code);
  }
  for (const bad of ['../x', 'f7k', 'f7k3m2', '', 'https://x.example/', 'x/?join=']) {
    expect(readCode(bad)).toBeNull();
  }
  expect(isCode('../x')).toBe(false);
  // letters that a code never has stand for the ones they look or sound like
  expect(readCode('01bzg')).toBe('ql826');
});

test('what a page says to the relay', () => {
  expect(readToRelay('{"join":"f7k3m","back":1,"was":7,"pass":"p"}')).toEqual({
    join: 'f7k3m',
    back: true,
    watch: false,
    was: undefined,
    pass: 'p',
  });
  expect(readToRelay('{"join":"../x"}')).toBeNull();
  expect(readToRelay('{"ask":"nonsense"}')).toBeNull();
  expect(readToRelay('{"d":0}')).toEqual({ d: 0 });
  expect(readToRelay('{"d":0,"to":["a",7]}')).toEqual({ d: 0, to: ['a'] });
  expect(readToRelay('{"join":"f7k3m","watch":1}')).toMatchObject({ back: false, watch: true });
  expect(readFromRelay('{"no":"nonsense"}')?.no).toBeUndefined();
  expect(readFromRelay('{"no":"today"}')?.no).toBe('today');
  const ad = { host: 'Ana', map: 'river', n: 2, now: 'begun' };
  expect(readToRelay(JSON.stringify({ ad: { ...ad, run: true } }))).toEqual({
    ad: { ...ad, run: true },
  });
  expect(readToRelay(JSON.stringify({ ad: { ...ad, run: 1 } }))).toEqual({ ad });
  expect(readFromRelay('{"rooms":null}')?.rooms).toBeNull();
});

test('the address of the socket names the room, and no secret', () => {
  const to = (a: Parameters<typeof addressFor>[0]) => {
    const [path, search] = addressFor(a).split('?');
    expect(path).toBe('/play');
    return readAddress(`?${search}`);
  };
  expect(to({ list: 1 })).toBe('list');
  expect(to({ open: 1 })).toBe('open');
  expect(to({ ask: 'f7k3m' })).toEqual({ room: 'f7k3m' });
  const back = { join: 'f7k3m', back: true, was: 'hidden', pass: 'hidden' };
  expect(to(back)).toEqual({ room: 'f7k3m' });
  expect(addressFor(back)).not.toContain('hidden');
  for (const bad of ['', '?', '?room=', '?room=../x', '?room=F7K3M', '?join=f7k3m']) {
    expect(readAddress(bad), bad).toBeNull();
  }
});

test('a server that has done all it may do in a day', async () => {
  const answer = (status: number) =>
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status })));
  answer(429);
  expect(await fullToday('https://play.example')).toBe(true);
  answer(200);
  expect(await fullToday('https://play.example')).toBe(false);
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
  expect(await fullToday('https://play.example')).toBe(false);
  vi.unstubAllGlobals();
});
