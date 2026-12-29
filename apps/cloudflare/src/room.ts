// The object of one room. It passes the messages of its players on, and sleeps as soon as nobody says anything: the
// connections stay, and Cloudflare answers the signs of life for it. So it uses no timers, only the one alarm it has.
//
// An object that sleeps forgets everything in memory. What it needs again is pinned to the connections, which costs
// nothing. Only what must outlive them is written to storage, a few times in the life of a room.
import { DurableObject } from 'cloudflare:workers';
import type { Ad, Arrival, FromRelay, Refusal, ToRelay } from '@tyrants/net/relay';
import { BEAT, LEFT, readToRelay, SIGN } from '@tyrants/net/relay';
import {
  Allowance,
  EMPTY,
  entry,
  type Guest,
  HELLO,
  REMEMBER,
  Room,
  samePass,
  SILENCE,
  tooLong,
} from '@tyrants/rooms';
import { ASKER, type Env, lobbyOf, OPENING, readSettings } from './env.ts';
import { RENEW } from './lobby.ts';
import { hangUp, newSocket, refusalFor, tell } from './say.ts';
import { sign } from './sign.ts';

/** Milliseconds after which a room ends in which no battle runs, however many pages are still open. */
const IDLE = 3 * 3_600_000;
/** Milliseconds between two looks whether everybody is still there, for a room in which nobody speaks. */
const LOOK = 600_000;

/** In storage: the state of the room. Without it there has been no room here lately. */
interface Kept {
  /** False when it is over. The code is remembered for a while. */
  open: boolean;
  /** When it opened, or ended. */
  since: number;
  /** When the last player dropped out, or 0 while one is here. */
  empty: number;
}

/** Pinned to each connection. */
interface Note extends Guest {
  /** Stands for their address. */
  asker: string;
  /** They come to open the room. */
  opens: boolean;
  /** Counts the connections, so that their order is known. */
  n: number;
  since: number;
  /** They have said why they have come, and they are in the room. */
  known: boolean;
  inside: boolean;
  heard?: number;
  /** What the room knows about itself. One of the guests carries it. */
  state?: State;
  /** Sent away. Cloudflare may still know the connection for a moment. */
  gone?: true;
}
interface State {
  ad: Ad | null;
  /** Did the one who carries it say so? */
  keeper: boolean;
  /** Since when no battle runs, or 0 while one does. */
  still: number;
  /** When the lobby was last told that the room is there. */
  renewed: number;
}

interface Client extends Note {
  ws: WebSocket;
  allowance: Allowance;
  /** When they last said something, and when that was last pinned. */
  heard: number;
  pinned: number;
}

const random = (bytes: number): string =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
    .replaceAll('+', '-')
    .replaceAll('/', '_');

function noteOf(ws: WebSocket): Note | null {
  const note: Note | null = ws.deserializeAttachment();
  return note?.gone ? null : note;
}

export class BattleRoom extends DurableObject<Env> {
  private readonly code: string;
  private readonly clients = new Map<WebSocket, Client>();
  private kept: Kept | null;
  /** The room, or null when there is none. */
  private room: Room<Client> | null = null;
  private still = Date.now();
  /**
   * When this object last looked who is silent, and last told the lobby that the room is there. After a sleep it looks
   * at once: it slept because nobody had spoken for ten seconds, and whoever is quiet gives signs of life meanwhile.
   */
  private looked = 0;
  private renewed = 0;
  private listed = 'null';
  private pass: Promise<string> | null = null;
  private opening: Promise<Refusal | null> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.code = ctx.id.name ?? '';
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(SIGN, SIGN));
    this.kept = ctx.storage.kv.get<Kept>('room') ?? null;
    this.wake();
  }

  /** Takes everything up again after a sleep. After a restart there are no connections any more. */
  private wake(): void {
    if (this.kept?.open) {
      this.room = new Room<Client>(this.code, this.kept.empty || Date.now());
    }
    const found = this.ctx.getWebSockets().map((ws) => ({ ws, note: noteOf(ws) }));
    found.sort((a, b) => (a.note?.n ?? 0) - (b.note?.n ?? 0));
    found.forEach(({ ws }) => this.takeUp(ws));
  }

  /** Reads from a connection who it is, and what the room gave it to keep. */
  private takeUp(ws: WebSocket): Client | undefined {
    const note = noteOf(ws);
    if (!note) {
      return;
    }
    const c: Client = {
      ...note,
      ws,
      watches: !!note.watches,
      allowance: new Allowance(note.watches),
      heard: note.heard ?? note.since,
      pinned: note.heard ?? 0,
    };
    this.clients.set(ws, c);
    const r = this.room;
    if (r && c.inside) {
      r.guests.add(c);
      if (c.state) {
        r.ad = c.state.ad;
        r.keeper = c.state.keeper ? c : null;
        this.still = c.state.still;
        this.renewed = c.state.renewed;
      }
    }
    return c;
  }

  // ---- what is kept
  private pin(c: Client): void {
    const { id, secret, watches, asker, opens, n, since, known, inside, pinned, state } = c;
    c.ws.serializeAttachment({
      id,
      secret,
      watches,
      asker,
      opens,
      n,
      since,
      known,
      inside,
      ...(known && pinned > 0 && { heard: pinned }),
      ...(state && { state }),
    } satisfies Note);
  }

  /** Gives what the room knows about itself to its keeper, or to the oldest guest. */
  private pinState(): void {
    const r = this.room;
    const [oldest] = r?.guests ?? [];
    const carrier = r?.keeper ?? oldest;
    for (const c of r?.guests ?? []) {
      if (c === carrier) {
        c.state = {
          ad: r?.ad ?? null,
          keeper: c === r?.keeper,
          still: this.still,
          renewed: this.renewed,
        };
        this.pin(c);
      } else if (c.state) {
        delete c.state;
        this.pin(c);
      }
    }
  }

  private keep(kept: Kept): void {
    if (JSON.stringify(kept) !== JSON.stringify(this.kept)) {
      this.kept = kept;
      this.ctx.storage.kv.put('room', kept);
    }
  }

  /** Writes down whether someone is here, and sets the alarm for when there is next something to do. */
  private async settle(): Promise<void> {
    const now = Date.now();
    const { room: r, kept } = this;
    if (!kept) {
      return;
    }
    let due = kept.since + REMEMBER;
    if (r) {
      const played = r.players.length > 0;
      this.keep({ ...kept, empty: played ? 0 : r.empty });
      due = played
        ? Math.min(now + LOOK, this.still ? this.still + IDLE : Infinity)
        : r.empty + EMPTY + 1;
    }
    // an alarm that comes too early does no harm: it is set again then
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null || alarm > due) {
      await this.ctx.storage.setAlarm(Math.max(due, now + 1000));
    }
  }

  // ---- coming in
  override async fetch(q: Request): Promise<Response> {
    const opens = q.headers.has(OPENING);
    if (opens && (this.kept || this.clients.size)) {
      return new Response(null, { status: 409 });
    }
    const { ours, answer } = newSocket();
    this.ctx.acceptWebSocket(ours);
    const now = Date.now();
    const c: Client = {
      ws: ours,
      id: `p${random(6)}`,
      secret: random(12),
      watches: false,
      asker: q.headers.get(ASKER) ?? '',
      opens,
      n: Math.max(0, ...[...this.clients.values()].map((x) => x.n)) + 1,
      since: now,
      known: false,
      inside: false,
      allowance: new Allowance(),
      heard: now,
      pinned: 0,
    };
    this.clients.set(ours, c);
    this.pin(c);
    return answer;
  }

  /** The first message: why they have come. */
  private async greet(c: Client, m: ToRelay): Promise<void> {
    c.known = true;
    this.pin(c);
    if ('ask' in m && m.ask === this.code) {
      const how = entry(this.room, { over: !!this.kept, pass: false });
      const is = how === 'again' ? 'missing' : how;
      if (await lobbyOf(this.env).knock(c.asker, is === 'missing')) {
        tell(c.ws, { is });
        await this.bye(c, { code: 1000 });
      } else {
        await this.refuse(c, 'many');
      }
      return;
    }
    let no: Refusal | null;
    if ('open' in m && c.opens) {
      no = await this.begin(c, false);
    } else if ('join' in m && m.join === this.code) {
      no = await this.join(c, m);
      if (!no && m.watch) {
        c.watches = true;
        c.allowance = new Allowance(true);
      }
    } else {
      await this.bye(c, { code: 1008 });
      return;
    }
    const pass = no ? '' : await this.passTo();
    const r = this.room;
    const why = no ?? (!r ? 'over' : 'join' in m ? r.how(m) : 'open');
    if (why !== 'open' || !r) {
      await this.refuse(c, why === 'open' ? 'over' : why);
      return;
    }
    // they may have gone again while the lobby was asked
    if (this.clients.has(c.ws)) {
      c.inside = true;
      r.guests.add(c);
      this.pin(c);
      this.pinState();
      tell(c.ws, r.greeting(c, pass, readSettings(this.env).urls));
      this.tellAll(r.present);
    }
    await this.settle();
  }

  /** Why they may not come in, or null. */
  private async join(
    c: Client,
    { back, watch, was, pass }: Extract<Arrival, { join: string }>,
  ): Promise<Refusal | null> {
    // without a secret anybody could make one
    const real =
      !this.room &&
      !!pass &&
      !!readSettings(this.env).secret &&
      samePass(await this.passTo(), pass);
    const how = () => entry(this.room, { over: !!this.kept, back, watch, pass: real });
    const before = this.room?.before(was) ?? [];
    // whoever knows a secret of this room does not guess its code
    if (!real && !before.length) {
      if (!(await lobbyOf(this.env).knock(c.asker, how() === 'missing'))) {
        return 'many';
      }
    }
    // their old connection may still seem to be here. It goes without a word, because they are not gone
    for (const old of before) {
      await this.bye(old, { code: 1000, quiet: true });
    }
    const is = how();
    return is === 'again' ? this.begin(c, true) : is === 'open' ? null : is;
  }

  /** Makes the room, if the lobby allows it. Serialized so concurrent callers cannot double-open. */
  private begin(c: Client, again: boolean): Promise<Refusal | null> {
    return this.room
      ? Promise.resolve(null)
      : (this.opening ??= lobbyOf(this.env)
          .open(this.code, c.asker, again)
          .then((no) => {
            if (!no && !this.room) {
              const now = Date.now();
              this.still = this.renewed = now;
              this.room = new Room<Client>(this.code, now);
              this.keep({ open: true, since: now, empty: now });
            }
            return no;
          })
          .finally(() => {
            this.opening = null;
          }));
  }

  /** Shows that whoever has it was in this room. */
  private passTo(): Promise<string> {
    return (this.pass ??= sign(readSettings(this.env).secret, this.code));
  }

  // ---- in the room
  private tellAll(m: FromRelay, whom: Iterable<Client> = this.room?.guests ?? []): void {
    const text = JSON.stringify(m);
    for (const c of whom) {
      tell(c.ws, text);
    }
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const c = this.clients.get(ws);
    if (!c) {
      return;
    }
    c.heard = Date.now();
    if (typeof raw !== 'string' || tooLong(raw)) {
      await this.bye(c, { code: 1009 });
      return;
    }
    const may = c.allowance.take(raw.length);
    if (may !== 'fine') {
      if (may === 'flood') {
        await this.bye(c, { code: 1008 });
      }
      return;
    }
    const m = readToRelay(raw);
    if (m && !c.known) {
      try {
        await this.greet(c, m);
      } catch (e) {
        console.error('Could not let someone in', e);
        await this.refuse(c, refusalFor(e));
      }
    } else if (m && c.inside) {
      await this.hear(c, m);
    }
    if (c.known && this.clients.has(c.ws) && c.heard - c.pinned >= BEAT) {
      c.pinned = c.heard;
      this.pin(c);
    }
    await this.look(c.heard);
  }

  private async hear(c: Client, m: ToRelay): Promise<void> {
    if ('d' in m) {
      this.tellAll({ f: c.id, d: m.d }, this.room?.hearers(c, m.to));
    } else if ('ad' in m && this.room?.tell(c, m.ad)) {
      this.still = m.ad?.run ? 0 : this.still || Date.now();
      this.pinState();
      await this.list();
    }
  }

  /** Tells the lobby how the room is to be shown, when the rooms are shown to everyone and this has changed. */
  private async list(): Promise<void> {
    const open = this.room?.listed ?? null;
    const text = JSON.stringify(open);
    if (this.room && text !== this.listed && readSettings(this.env).listRooms) {
      this.listed = text;
      // the lobby hears of it again within the hour
      await lobbyOf(this.env)
        .known(this.code, open)
        .catch(() => {});
    }
  }

  // ---- going
  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    // when this wakes the object, the connection is no longer among those that Cloudflare names
    const c = this.clients.get(ws) ?? this.takeUp(ws);
    const left = code === LEFT;
    if (c) {
      await this.bye(c, { code: left ? LEFT : 1000, left });
    } else {
      hangUp(ws, 1000);
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1006);
  }

  private async refuse(c: Client, no: Refusal): Promise<void> {
    tell(c.ws, { no, u: readSettings(this.env).urls });
    await this.bye(c, { code: 1008 });
  }

  /** Ends a connection. `left`: they have gone for good. `quiet`: nobody has to hear of it. */
  private async bye(
    c: Client,
    { code, left = false, quiet = false }: { code: number; left?: boolean; quiet?: boolean },
  ): Promise<void> {
    if (!this.clients.delete(c.ws)) {
      return;
    }
    c.ws.serializeAttachment({ gone: true });
    hangUp(c.ws, code);
    const r = this.room;
    if (!c.inside || !r) {
      return;
    }
    r.leave(c);
    if (left && !c.watches && !r.players.length) {
      await this.end();
      return;
    }
    this.pinState();
    if (!quiet) {
      this.tellAll(r.present);
      await this.list();
      if (!r.players.length) {
        await this.settle();
      }
    }
  }

  /** The room is over, also for those who still watch it. */
  private async end(why: Refusal = 'over'): Promise<void> {
    const rest = [...(this.room?.guests ?? [])];
    this.tellAll({ no: why }, rest);
    this.room = null;
    this.keep({ open: false, since: Date.now(), empty: 0 });
    for (const c of rest) {
      await this.bye(c, { code: 1008 });
    }
    await this.settle();
    // if the lobby cannot be reached now, it forgets the room by itself after a while
    await lobbyOf(this.env)
      .closed(this.code)
      .catch(() => {});
  }

  /** Sends those away who have been silent for too long. */
  private async look(now: number, every = BEAT): Promise<void> {
    if (now - this.looked < every) {
      return;
    }
    this.looked = now;
    for (const c of this.clients.values()) {
      const sign = this.ctx.getWebSocketAutoResponseTimestamp(c.ws)?.getTime() ?? 0;
      if (now - Math.max(c.heard, sign) > SILENCE || (!c.known && now - c.since > HELLO)) {
        await this.bye(c, { code: 1001 });
      }
    }
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    await this.look(now, 0);
    const { room: r, kept } = this;
    if (r?.deserted(now)) {
      await this.end();
      return;
    }
    if (r?.guests.size && this.still && now - this.still >= IDLE) {
      await this.end('idle');
      return;
    }
    if (r && now - this.renewed >= RENEW) {
      this.renewed = now;
      this.pinState();
      await lobbyOf(this.env)
        .known(this.code, readSettings(this.env).listRooms ? r.listed : null)
        .catch(() => {});
    }
    if (kept && !r && now - kept.since >= REMEMBER) {
      this.kept = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.settle();
  }
}
