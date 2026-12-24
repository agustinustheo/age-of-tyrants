// A real server in a process of its own.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anyPort, until } from '@tyrants/rooms/suite';

export { Page, until, wait } from '@tyrants/rooms/suite';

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
