import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openServerReports } from '../src/server.ts';
import type { Notes } from '../src/index.ts';
import { Telemetry } from '../src/index.ts';
import { standIn, until } from './support.ts';

const NOTES: Notes = {
  tags: { map: 'fjord', place: 'playing' },
  battle: { seed: 42, tick: 1200 },
  device: { screen: '1920x1080' },
};
let there: Awaited<ReturnType<typeof standIn>>;

beforeEach(async () => {
  there = await standIn();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await there.close();
});

function open(o: { dsn?: string; key?: string; sharing?: boolean } = {}): Telemetry {
  const t = new Telemetry();
  t.start(
    {
      dsn: o.dsn ?? there.dsn,
      posthogKey: o.key ?? 'phc_test',
      posthogHost: `http://127.0.0.1:${there.port}`,
      release: 'age-of-tyrants@0.0.0+test',
      environment: 'test',
    },
    o.sharing ?? true,
    () => NOTES,
  );
  return t;
}
const quiet = () => new Promise((done) => setTimeout(done, 150));

test('an error goes out once with the facts, and without who and where the player is', async () => {
  const t = open();
  t.step('setup');
  const thrown = new Error('Broken at http://10.0.0.7:5173/?join=k7mpq');
  const id = t.report(thrown, { where: 'frame loop', extra: { turn: 3 } });
  t.report(thrown, { where: 'frame loop' });
  await until(() => there.sent.length > 0);
  await quiet();
  expect(there.sent).toHaveLength(1);
  const event = JSON.parse(there.sent[0].items[0].text);
  expect(event.event_id).toBe(id);
  expect(event.release).toBe('age-of-tyrants@0.0.0+test');
  expect(event.environment).toBe('test');
  expect(event.tags).toMatchObject({ map: 'fjord', where: 'frame loop' });
  expect(event.contexts.battle).toMatchObject({ seed: 42 });
  expect(event.extra).toMatchObject({ turn: 3, times: 1 });
  expect(event.exception.values[0].value).toBe('Broken at /?join=…');
  expect(event.breadcrumbs[0].message).toBe('setup');
  expect(event.user).toBeUndefined();
  expect(event.sdk.settings.infer_ip).toBe('never');
  for (const secret of ['k7mpq', '10.0.0.7', process.cwd()]) {
    expect(there.sent[0].text).not.toContain(secret);
  }
});

test('a bug report arrives with its picture and battle', async () => {
  const t = open({ sharing: false });
  const ok = await t.send({
    text: 'The gate is stuck',
    notes: NOTES,
    picture: new Uint8Array([255, 216, 10, 10, 255]),
    save: '{"v":2}',
  });
  expect(ok).toBe(true);
  const { items } = there.sent[0];
  expect(items.map((i) => i.head.type)).toEqual(['feedback', 'attachment', 'attachment']);
  expect(JSON.parse(items[0].text).contexts.feedback.message).toBe('The gate is stuck');
  expect(items[2].text).toBe('{"v":2}');
});

test('a bug report that does not arrive says so', async () => {
  there.state.status = 500;
  expect(await open().send({ text: 'x', notes: NOTES })).toBe(false);
  there.state.status = 429;
  expect(await open().send({ text: 'x', notes: NOTES })).toBe(false);
  expect(await open({ dsn: 'http://abc@127.0.0.1:1/7' }).send({ text: 'x', notes: NOTES })).toBe(
    false,
  );
});

test('events go out together, as nobody in particular', async () => {
  const t = open();
  t.track('game_loaded', { seconds: 1.2, touch: false, screen: '1920x1080' });
  t.track('room_joined', { players: 3 });
  t.flush();
  await until(() => there.sent.length > 0);
  expect(there.sent).toHaveLength(1);
  const { api_key, batch } = JSON.parse(there.sent[0].text);
  expect(there.sent[0].path).toBe('/batch/');
  expect(api_key).toBe('phc_test');
  expect(batch.map((e: { event: string }) => e.event)).toEqual(['game_loaded', 'room_joined']);
  expect(batch[0].properties).toMatchObject({
    seconds: 1.2,
    $process_person_profile: false,
    $geoip_disable: true,
  });
});

test('nothing leaves without keys, before the start or when it is switched off', async () => {
  const bare = open({ dsn: '', key: '' });
  const off = open({ sharing: false });
  for (const t of [bare, off, new Telemetry()]) {
    expect(t.sharing).toBe(false);
    t.report(new Error('x'), { where: 'test' });
    t.track('error_shown', { where: 'test' });
    t.flush();
  }
  expect(await bare.send({ text: 'x', notes: NOTES })).toBe(false);
  const later = open();
  later.track('error_shown', { where: 'test' });
  later.share(false);
  later.flush();
  await quiet();
  expect(there.sent).toHaveLength(0);
});

test('errors of browser extensions are not ours', async () => {
  const e = new Error('x');
  e.stack = 'Error: x\n at f (chrome-extension://abcdef/content.js:1:1)';
  open().report(e, { where: 'page' });
  open().report('Script error.', { where: 'page' });
  await quiet();
  expect(there.sent).toHaveLength(0);
});

test('the server reports its own errors', async () => {
  const r = openServerReports({
    dsn: there.dsn,
    release: 'age-of-tyrants@0.0.0',
    environment: 'test',
  });
  r.report(new Error('The relay broke'), 'relay');
  await r.flush();
  await until(() => there.sent.length > 0);
  const event = JSON.parse(there.sent[0].items[0].text);
  expect(event.exception.values[0].value).toBe('The relay broke');
  expect(event.tags.where).toBe('relay');
  expect(event.server_name).toBeUndefined();
  expect(there.sent[0].text).not.toContain(process.cwd());
});
