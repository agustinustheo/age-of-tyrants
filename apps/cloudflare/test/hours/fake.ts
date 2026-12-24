// A small stand-in for Cloudflare, in which hours pass at once and the objects forget everything whenever the test says.
// It knows only what the Worker uses.
import type { FromRelay, ToRelay } from '@tyrants/net/relay';
import { addressFor } from '@tyrants/net/relay';
import { vi } from 'vitest';
import type { Env } from '../../src/env.ts';

/** The page's end and the object's end of a connection. */
class FakeSocket {
  other: FakeSocket | null = null;
  readonly heard: string[] = [];
  /** Hears messages and the end. */
  onmessage: ((text: string) => void) | null = null;
  onclose: ((code: number) => void) | null = null;
  closed = 0;
  note: unknown = null;
  answered: Date | null = null;

  accept(): void {}
  send(text: string): void {
    if (this.closed) {
      throw new Error('closed');
    }
    this.other?.heard.push(text);
    this.other?.onmessage?.(text);
  }
  close(code: number): void {
    if (!this.closed) {
      this.closed = code;
      this.other?.onclose?.(code);
    }
  }
  serializeAttachment(v: unknown): void {
    const text = JSON.stringify(v);
    if (text.length > 16384) {
      throw new Error('Too long to pin');
    }
    this.note = JSON.parse(text);
  }
  deserializeAttachment(): unknown {
    return structuredClone(this.note);
  }
}

vi.stubGlobal(
  'WebSocketPair',
  class {
    0 = new FakeSocket();
    1 = new FakeSocket();
    constructor() {
      this[0].other = this[1];
      this[1].other = this[0];
    }
  },
);
vi.stubGlobal(
  'WebSocketRequestResponsePair',
  class {
    readonly request: string;
    readonly response: string;
    constructor(request: string, response: string) {
      this.request = request;
      this.response = response;
    }
  },
);
// Node allows no answer 101
vi.stubGlobal(
  'Response',
  class {
    readonly status: number;
    readonly webSocket: FakeSocket | undefined;
    constructor(
      _: unknown,
      { status = 200, webSocket }: { status?: number; webSocket?: FakeSocket } = {},
    ) {
      this.status = status;
      this.webSocket = webSocket;
    }
  },
);

/** What the class of an object has to offer. */
interface Instance {
  fetch(q: Request): Promise<Response>;
  alarm(): Promise<void>;
  webSocketMessage(ws: unknown, text: string): Promise<void>;
  webSocketClose(ws: unknown, code: number): Promise<void>;
}
type Class = new (ctx: never, env: never) => unknown;

class FakeObject {
  readonly stored = new Map<string, unknown>();
  alarmAt: number | null = null;
  sockets: { ws: FakeSocket; tags: string[] }[] = [];
  private instance: Instance | null = null;
  readonly name: string;
  private readonly cloud: Cloud;
  private readonly kind: Class;

  constructor(cloud: Cloud, kind: Class, name: string) {
    this.cloud = cloud;
    this.kind = kind;
    this.name = name;
  }

  private readonly ctx = () => ({
    id: { name: this.name },
    storage: {
      kv: {
        get: (key: string) => structuredClone(this.stored.get(key)),
        put: (key: string, v: unknown) => {
          this.cloud.writes++;
          this.stored.set(key, structuredClone(v));
        },
        delete: (key: string) => this.stored.delete(key),
        list: ({ prefix = '' }: { prefix?: string } = {}) =>
          [...this.stored].filter(([key]) => key.startsWith(prefix)),
      },
      getAlarm: () => Promise.resolve(this.alarmAt),
      setAlarm: (at: number) => {
        this.cloud.writes++;
        this.alarmAt = at;
        return Promise.resolve();
      },
      deleteAll: () => {
        this.stored.clear();
        return Promise.resolve();
      },
    },
    setWebSocketAutoResponse: () => {},
    getWebSocketAutoResponseTimestamp: (ws: FakeSocket) => ws.answered,
    getWebSockets: (tag?: string) =>
      this.sockets.filter(({ tags }) => !tag || tags.includes(tag)).map(({ ws }) => ws),
    acceptWebSocket: (ws: FakeSocket, tags: string[] = []) => {
      this.sockets.push({ ws, tags });
      const { other } = ws;
      if (other) {
        other.send = (text) => {
          if (text === '{"b":1}') {
            ws.answered = new Date();
            other.heard.push(text);
          } else {
            this.cloud.run(this, (o) => o.webSocketMessage(ws, text));
          }
        };
        other.close = (code) => {
          other.closed = code;
          this.sockets = this.sockets.filter((s) => s.ws !== ws);
          this.cloud.run(this, (o) => o.webSocketClose(ws, code));
        };
      }
      ws.onclose = null;
    },
  });

  get awake(): Instance {
    this.instance ??= new this.kind(this.ctx() as never, this.cloud.env as never) as Instance;
    return this.instance;
  }

  sleep(): void {
    this.instance = null;
  }

  /** The machine under it goes away: the connections break without a word to the object. */
  crash(): void {
    this.sleep();
    for (const { ws } of this.sockets.splice(0)) {
      ws.close(1006);
    }
  }
}

export class Cloud {
  readonly objects = new Map<string, FakeObject>();
  readonly env: Env;
  writes = 0;
  /** What every call of an object fails with. */
  fault: Error | null = null;
  private busy: Promise<unknown> = Promise.resolve();
  private readonly running = new Set<Promise<unknown>>();

  constructor(kinds: { ROOMS: Class; LOBBY: Class }, vars: Record<string, string> = {}) {
    const space = (kind: 'ROOMS' | 'LOBBY') => ({
      getByName: (name: string) => {
        const o = this.object(kind, name, kinds[kind]);
        return new Proxy(
          {},
          {
            get:
              (_, method: string) =>
              async (...args: unknown[]) => {
                if (this.fault) {
                  throw this.fault;
                }
                const instance = o.awake as unknown as Record<string, (...a: unknown[]) => unknown>;
                return instance[method](...args);
              },
          },
        );
      },
    });
    this.env = {
      ROOMS: space('ROOMS'),
      LOBBY: space('LOBBY'),
      CONNECTS: { limit: () => Promise.resolve({ success: true }) },
      ROOM_SECRET: 'a long secret',
      ...vars,
    } as unknown as Env;
  }

  private object(kind: string, name: string, of: Class): FakeObject {
    const key = `${kind} ${name}`;
    let o = this.objects.get(key);
    if (!o) {
      o = new FakeObject(this, of, name);
      this.objects.set(key, o);
    }
    return o;
  }

  room(code: string): FakeObject {
    const o = this.objects.get(`ROOMS ${code}`);
    if (!o) {
      throw new Error(`There is no object for ${code}`);
    }
    return o;
  }

  /** Lets an object do something as soon as the others are done. */
  run(o: FakeObject, what: (i: Instance) => Promise<void>): void {
    const p = this.busy.then(() => what(o.awake));
    this.busy = p;
    this.running.add(p);
  }

  /** Waits until all have done what they had to do. Then all of them fall asleep. */
  async rest(): Promise<void> {
    while (this.running.size) {
      const all = [...this.running];
      await Promise.all(all);
      all.forEach((p) => this.running.delete(p));
    }
    for (const o of this.objects.values()) {
      o.sleep();
    }
  }

  /** Lets time pass, with the alarms in it. `every`: what happens again and again meanwhile. */
  async pass(ms: number, every?: { ms: number; do: () => void }): Promise<void> {
    await this.rest();
    const end = Date.now() + ms;
    let next = every ? Date.now() + every.ms : Infinity;
    for (;;) {
      const alarms = [...this.objects.values()].map((o) => o.alarmAt ?? Infinity);
      const at = Math.min(end, next, ...alarms);
      vi.setSystemTime(Math.max(Date.now(), at));
      if (at === next && every) {
        every.do();
        next += every.ms;
      }
      for (const o of this.objects.values()) {
        if (o.alarmAt !== null && o.alarmAt <= Date.now()) {
          o.alarmAt = null;
          await o.awake.alarm();
        }
      }
      await this.rest();
      if (at === end) {
        return;
      }
    }
  }
}

/** A page of the game, that has connected to the Worker. */
export class FakePage {
  private readonly socket: FakeSocket;
  readonly all: FromRelay = {};
  readonly got: unknown[] = [];

  private constructor(socket: FakeSocket) {
    this.socket = socket;
    for (const text of socket.heard) {
      this.read(text);
    }
    socket.onmessage = (text) => this.read(text);
    socket.onclose = (code) => {
      this.socket.closed = code;
    };
  }

  static async open(
    cloud: Cloud,
    worker: { fetch(q: Request, env: Env): Promise<Response> },
    first: ToRelay,
  ): Promise<FakePage> {
    const at = 'd' in first || 'ad' in first ? '/play' : addressFor(first);
    const q = new Request(`https://play.example.com${at}`);
    // Node keeps these two headers for itself
    const headers = new Map([
      ['Upgrade', 'websocket'],
      ['Host', 'play.example.com'],
    ]);
    const get = q.headers.get.bind(q.headers);
    q.headers.get = (name) => headers.get(name) ?? get(name);
    const r = await worker.fetch(q, cloud.env);
    const page = new FakePage((r as unknown as { webSocket: FakeSocket }).webSocket);
    if (!page.closed) {
      page.send(first);
    }
    await cloud.rest();
    return page;
  }

  private read(text: string): void {
    const m: FromRelay = JSON.parse(text);
    Object.assign(this.all, m);
    if (m.f) {
      this.got.push(m.d);
    }
  }
  get closed(): number {
    return this.socket.closed || (this.socket.other?.closed ?? 0);
  }
  send(m: unknown): void {
    this.socket.send(JSON.stringify(m));
  }
  close(code: number): void {
    this.socket.close(code);
  }
}
