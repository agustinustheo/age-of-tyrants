// The Worker: it stands at the door of /play and sends each connection to the object of its room. It keeps nothing.
// Everything else at this address is a file, which Cloudflare hands out without it: see wrangler.jsonc.
import { newCode, readAddress, RELAY_PATH } from '@tyrants/net/relay';
import { BadSetting, home, sameSite } from '@tyrants/rooms';
import { ASKER, type Env, lobbyOf, OPENING, readSettings } from './env.ts';
import { newSocket, refusalFor, refuse, tell } from './say.ts';
import { sign } from './sign.ts';

export { Lobby } from './lobby.ts';
export { BattleRoom } from './room.ts';

/** Codes to try for a new room. That even one of them is taken is very rare. */
const CODES = 5;

export default {
  async fetch(q, env): Promise<Response> {
    const { pathname, search } = new URL(q.url);
    if (pathname === '/healthz') {
      return health(env);
    }
    const to = pathname === RELAY_PATH ? readAddress(search) : null;
    if (!to || q.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Not found', { status: 404 });
    }
    const { urls, origins, listRooms, secret } = readSettings(env);
    if (!sameSite(q.headers.get('Origin'), [q.headers.get('Host')], [...origins, ...urls])) {
      return refuse('site', urls);
    }
    // the objects count by address, but only this Worker ever sees one
    const asker = await sign(secret, home(q.headers.get('CF-Connecting-IP') ?? ''));
    if (!(await env.CONNECTS.limit({ key: asker })).success) {
      return refuse('many', urls);
    }
    if (to === 'list' && !listRooms) {
      return noList();
    }
    const headers = new Headers(q.headers);
    headers.set(ASKER, asker);
    headers.delete(OPENING);
    try {
      if (to === 'list') {
        return await lobbyOf(env).fetch(new Request(q, { headers }));
      }
      if (to !== 'open') {
        return await env.ROOMS.getByName(to.room).fetch(new Request(q, { headers }));
      }
      // Cloudflare puts a new object near whoever calls it first, so the call has to come from here
      headers.set(OPENING, '1');
      for (let i = 0; i < CODES; i++) {
        const r = await env.ROOMS.getByName(newCode()).fetch(new Request(q, { headers }));
        if (r.status !== 409) {
          return r;
        }
      }
      return refuse('busy', urls);
    } catch (e) {
      return refuse(refusalFor(e), urls);
    }
  },
} satisfies ExportedHandler<Env>;

/** Says that the server runs, or which of its settings is wrong. */
function health(env: Env): Response {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    readSettings(env);
    return Response.json({ ok: true }, { headers });
  } catch (e) {
    const why = e instanceof BadSetting ? e.message : 'Something is wrong';
    return Response.json({ ok: false, why }, { status: 500, headers });
  }
}

/** This server does not show its rooms. The page keeps the connection to see whether the server can be reached. */
function noList(): Response {
  const { ours, answer } = newSocket();
  ours.accept();
  tell(ours, { rooms: null });
  return answer;
}
