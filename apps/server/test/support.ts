// A real server in a process of its own, and pages that talk to it.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FromRelay, OpenRoom } from '@tyrants/net/relay';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const anyPort = () => (20000 + Math.random() * 20000) | 0;

/** Waits until something is so, for at most `ms` milliseconds. */
export async function until(what: () => unknown, ms = 4000): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(15)) {
    if (what()) {
      return true;
    }
  }
  return !!what();
}

export class TestServer {
  readonly port = anyPort();
  readonly folder = mkdtempSync(join(tmpdir(), 'tyrants-'));
  readonly web = join(this.folder, 'dist');
  out = '';
  private child: ChildProcess | null = null;
  private readonly env: Record<string, string>;

  constructor(env: Record<string, string> = {}) {
    this.env = env;
    mkdirSync(join(this.web, 'assets'), { recursive: true });
    writeFileSync(join(this.web, 'index.html'), '<title>x</title>');
  }

  async start(): Promise<this> {
    const main = fileURLToPath(new URL('../src/main.ts', import.meta.url));
    const child = spawn(process.execPath, [main], {
      env: { ...process.env, PORT: String(this.port), WEB_DIR: this.web, ...this.env },
    });
    this.child = child;
    const had = this.out.length;
    for (const s of [child.stdout, child.stderr]) {
      s.on('data', (d) => {
        this.out += String(d);
      });
    }
    if (!(await until(() => this.out.length > had))) {
      throw new Error('The server did not start');
    }
    return this;
  }

  /** Resolves with the exit code. */
  stop(signal: NodeJS.Signals = 'SIGTERM'): Promise<number | null> {
    const { child } = this;
    this.child = null;
    return new Promise((r) => {
      if (!child) {
        r(null);
        return;
      }
      child.once('exit', r);
      child.kill(signal);
    });
  }

  async end(): Promise<void> {
    await this.stop('SIGKILL');
    rmSync(this.folder, { recursive: true });
  }
}

export class Page {
  readonly socket: WebSocket;
  id = '';
  secret = '';
  code = '';
  pass = '';
  no = '';
  is = '';
  peers: string[] = [];
  readonly got: [from: string, message: unknown][] = [];
  rooms: OpenRoom[] | null | undefined;
  closed = 0;

  constructor(port: number, first: unknown, headers: Record<string, string> = {}) {
    // Node's WebSocket takes headers, which the type for browsers does not know
    this.socket = new WebSocket(`ws://127.0.0.1:${port}/play`, {
      headers,
    } as unknown as string[]);
    this.socket.onopen = () => first !== undefined && this.send(first);
    this.socket.onmessage = (e) => {
      const m: FromRelay = JSON.parse(String(e.data));
      this.id = m.i ?? this.id;
      this.secret = m.k ?? this.secret;
      this.code = m.c ?? this.code;
      this.pass = m.s ?? this.pass;
      this.no = m.no ?? this.no;
      this.is = m.is ?? this.is;
      this.peers = m.p ?? this.peers;
      if (m.f) {
        this.got.push([m.f, m.d]);
      }
      if (m.rooms !== undefined) {
        this.rooms = m.rooms;
      }
    };
    this.socket.onclose = (e) => {
      this.closed = e.code;
    };
    this.socket.onerror = () => {
      this.closed ||= 1006;
    };
  }
  send(m: unknown): void {
    this.socket.send(JSON.stringify(m));
  }
  say(d: unknown): void {
    this.send({ d });
  }
}
