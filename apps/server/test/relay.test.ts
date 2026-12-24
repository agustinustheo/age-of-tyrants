// The server: what it serves, and that it passes messages between the players of a room. node test/relay.mjs
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { request } from 'http';

if (typeof WebSocket === 'undefined') {
  console.log('skipped: needs Node 22');
  process.exit(0);
}
const port = (20000 + Math.random() * 20000) | 0;
const srv = spawn(process.execPath, [fileURLToPath(new URL('../dev/serve.mjs', import.meta.url))], {
  env: { ...process.env, PORT: port },
});
await new Promise((r) => srv.stdout.once('data', r));
let bad = 0;
const ok = (n, c, x = '') => {
  if (!c) {
    bad++;
  }
  console.log(c ? 'ok  ' : 'BAD ', n, x);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const get = (p) =>
  new Promise((r) =>
    request({ port, path: p }, (q) => {
      q.resume();
      r(q.statusCode);
    }).end(),
  );

const enter = (q, o) =>
  new Promise((r, no) => {
    const w = new WebSocket(`ws://127.0.0.1:${port}/play?${q}`, o);
    const s = {
      w,
      id: null,
      p: [],
      got: [],
      rooms: null,
      say: (d) => w.send(JSON.stringify({ d })),
      raw: (t) => w.send(t),
      closed: false,
    };
    w.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.i) {
        s.id = m.i;
        r(s);
      }
      if (m.p) {
        s.p = m.p;
      }
      if (m.f) {
        s.got.push([m.f, m.d]);
      }
      if (m.rooms) {
        s.rooms = m.rooms;
        r(s);
      }
    };
    w.onclose = () => {
      s.closed = true;
      r(null);
    };
    w.onerror = () => {
      s.closed = true;
      r(null);
    };
  });

ok(
  'serves the game',
  (await get('/')) === 200 &&
    (await get('/js/match.js')) === 200 &&
    (await get('/art/title.jpg')) === 200,
);
ok(
  'serves nothing else',
  (
    await Promise.all(
      [
        '/.git/config',
        '/package.json',
        '/%2e%2e/%2e%2e/etc/passwd',
        '/js/../package.json',
        '/js/../../x',
        '/js/.x',
        '/concept/prompts.md',
      ].map(get),
    )
  ).every((c) => c === 404),
);
const l = await enter('list=1');
const a = await enter('room=k7mpq');
const b = await enter('room=k7mpq');
const c = await enter('room=other');
await wait(60);
ok(
  'players of a room see each other',
  a.p.join() === [a.id, b.id].join() && b.p.length === 2 && c.p.length === 1,
  a.p.join(),
);
a.say({ t: 'x', s: 'Zoë' });
await wait(60);
ok(
  'a message reaches the others of the room only',
  b.got.length === 1 &&
    b.got[0][0] === a.id &&
    b.got[0][1].s === 'Zoë' &&
    !a.got.length &&
    !c.got.length,
);
b.say('y'.repeat(40000));
await wait(80);
ok('long messages arrive whole', a.got[0]?.[1].length === 40000);
a.raw(JSON.stringify({ ad: { host: 'Ana', map: 'river', n: 2, junk: 'z'.repeat(99) } }));
await wait(60);
ok(
  'open battles are listed',
  JSON.stringify(l.rooms) === '[{"code":"k7mpq","host":"Ana","map":"river","n":2}]',
  JSON.stringify(l.rooms),
);
a.raw('{nonsense');
a.raw('null');
a.raw('[1]');
await wait(60);
ok('nonsense is ignored', !a.closed);
ok('a bad code is refused', (await enter('room=../x')) === null && (await enter('')) === null);
ok(
  'another website may not connect',
  (await enter('room=k7mpq', { headers: { origin: 'https://example.com' } })) === null,
);
b.raw('z'.repeat(70000));
await wait(100);
ok('oversized messages end the connection', b.closed && a.p.length === 1);
a.w.close();
await wait(100);
ok('the listing goes with the host', l.rooms.length === 0);
{
  const L = [];
  for (let i = 0; i < 13; i++) {
    L.push(await enter('room=crowd'));
  }
  ok('a room holds twelve connections', L.filter(Boolean).length === 12);
  const n = L[1].got.length;
  for (let i = 0; i < 900; i++) {
    L[0].say(i);
  }
  await wait(250);
  ok('a flood is cut off', L[1].got.length - n < 600, L[1].got.length - n);
}
console.log(bad ? bad + ' FAILED' : 'all passed');
srv.kill();
process.exit(bad ? 1 : 0);
