// The way in through a room of claude.ai, with a stand-in for claude.ai.
import { afterEach, expect, test, vi } from 'vitest';
import type { ClaudePeer, ClaudeRoom } from '../src/link/room.ts';
import { findClaudeRoom } from '../src/link/room.ts';
import type { Entry, Hub, RoomConnection } from '../src/index.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

class Place {
  readonly here = new Map<string, unknown>();
  readonly heard = new Set<() => void>();
  tell(): void {
    this.heard.forEach((f) => f());
  }
}

/** Pages that see the same rooms. Each page has one object in each room. */
function claude(): (me: string) => ClaudeRoom {
  const places = new Map<string, Place>();
  const room =
    (me: string) =>
    (name: string): ClaudeRoom => {
      const at = places.get(name) ?? new Place();
      places.set(name, at);
      at.here.set(me, undefined);
      const peers = (): ClaudePeer[] =>
        [...at.here].map(([peer, presence]) => ({ peer, presence, sameTab: peer === me }));
      return {
        name,
        connected: () => true,
        peers,
        onPeers(heard) {
          const f = () => heard({ peers: peers() });
          at.heard.add(f);
          return () => at.heard.delete(f);
        },
        presence: async (mine) => {
          at.here.set(me, mine);
          at.tell();
        },
        join: async (other) => room(me)(other),
        leave: async () => {
          at.here.delete(me);
          at.tell();
        },
      };
    };
  return (me) => room(me)('lobby');
}

async function pageOf(room: ClaudeRoom): Promise<Hub> {
  vi.stubGlobal('window', { claude: { use: async () => room } });
  const hub = await findClaudeRoom();
  if (!hub) {
    throw new Error('no room');
  }
  return hub;
}
const inside = (e: Entry): RoomConnection => {
  if ('no' in e) {
    throw new Error(e.no);
  }
  return e.link;
};

test('friends find each other there, and a wrong code is a wrong code', async () => {
  const visit = claude();
  const ana = await pageOf(visit('ana'));
  const bo = await pageOf(visit('bo'));
  const a = inside(await ana.open());
  a.report({ host: 'Ana', map: 'river', n: 1, now: 'open' });
  expect(bo.games).toEqual([{ code: a.code, host: 'Ana', map: 'river', n: 1, now: 'open' }]);

  const b = inside(await bo.enter(a.code));
  expect(b.peers()).toEqual(['ana', 'bo']);
  const heard: unknown[] = [];
  b.hear = (from, m) => heard.push([from, m]);
  a.send({ t: 'bye' });
  ana.pump(1000);
  bo.pump(1000);
  expect(heard).toEqual([['ana', { t: 'bye' }]]);

  a.report({ host: 'Ana', map: 'river', n: 2, now: 'begun' });
  expect(bo.games).toEqual([]);
  const wrong = a.code === 'zzzzz' ? 'yyyyy' : 'zzzzz';
  expect(await bo.enter(wrong)).toEqual({ no: 'missing' });
}, 15_000);
