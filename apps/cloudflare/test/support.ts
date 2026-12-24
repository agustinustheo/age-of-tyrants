// A real server in Cloudflare's own runtime, on this computer.
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anyPort, until } from '@tyrants/rooms/suite';

export { Page, until, wait } from '@tyrants/rooms/suite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export class TestServer {
  readonly port = anyPort();
  private readonly folder = mkdtempSync(join(tmpdir(), 'tyrants-'));
  out = '';
  private child: ChildProcess | null = null;
  private readonly vars: Record<string, string>;

  constructor(vars: Record<string, string> = {}) {
    this.vars = vars;
    // a small game with the rules of the real one
    const web = join(this.folder, 'web');
    mkdirSync(join(web, 'assets'), { recursive: true });
    writeFileSync(join(web, 'index.html'), '<title>x</title>');
    writeFileSync(join(web, 'assets', 'main-abc123.js'), 'let x');
    copyFileSync(here('../../web/public/_headers'), join(web, '_headers'));
  }

  /** What the objects have stored stays from one start to the next. */
  async start(): Promise<this> {
    const args = [
      'dev',
      '--port',
      this.port,
      '--inspector-port',
      0,
      '--assets',
      `${this.folder}/web`,
    ];
    args.push('--persist-to', `${this.folder}/state`, '--show-interactive-dev-session=false');
    for (const [name, value] of Object.entries(this.vars)) {
      args.push('--var', `${name}:${value}`);
    }
    this.child = spawn(
      process.execPath,
      [here('../node_modules/wrangler/bin/wrangler.js'), ...args.map(String)],
      {
        cwd: here('..'),
        env: { ...process.env, CI: '1', WRANGLER_LOG_PATH: `${this.folder}/logs` },
        stdio: ['ignore', 'pipe', 'pipe'],
        // its runtime is a process of its own, which has to go as well
        detached: true,
      },
    );
    for (const s of [this.child.stdout, this.child.stderr]) {
      s?.on('data', (d) => {
        this.out += String(d);
      });
    }
    const up = () =>
      fetch(`http://127.0.0.1:${this.port}/healthz`).then(
        (r) => r.ok,
        () => false,
      );
    for (const end = Date.now() + 60_000; !(await up()); await until(() => false, 200)) {
      if (Date.now() > end || this.child.exitCode !== null) {
        throw new Error(`The server did not start: ${this.out}`);
      }
    }
    return this;
  }

  /** Kills it at once, as when a machine of Cloudflare goes away. */
  async stop(): Promise<void> {
    const { child } = this;
    this.child = null;
    if (child?.pid) {
      const gone = new Promise((r) => child.once('exit', r));
      process.kill(-child.pid, 'SIGKILL');
      await gone;
    }
  }

  async end(): Promise<void> {
    await this.stop();
    rmSync(this.folder, { recursive: true, force: true });
  }
}
