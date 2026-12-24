// A small driver for headless Chrome over its debugging port. No packages: Node 22 has WebSocket and fetch.
// It starts the installed Chrome with a throwaway profile, so the owner's own browser and profile are never touched.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 48942, width = 1920, height = 1080 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'tyrants-video-'));
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${dir}`,
      `--window-size=${width},${height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      '--hide-scrollbars',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--use-angle=metal',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--force-device-scale-factor=1',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let info = null;
  for (let i = 0; i < 100 && !info; i++) {
    await sleep(100);
    try {
      info = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(
        (t) => t.type === 'page',
      );
    } catch {
      /* not up yet */
    }
  }
  if (!info) {
    proc.kill();
    throw new Error('Chrome did not open its debugging port');
  }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((y, n) => {
    ws.onopen = y;
    ws.onerror = () => n(new Error('no debugging socket'));
  });
  let id = 0;
  const wait = new Map(),
    on = {};
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = wait.get(m.id);
      wait.delete(m.id);
      if (m.error) p.n(new Error(m.error.message));
      else p.y(m.result);
    } else on[m.method]?.(m.params);
  };
  const send = (method, params = {}) =>
    new Promise((y, n) => {
      wait.set(++id, { y, n });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send('Page.enable');
  await send('Runtime.enable');
  const page = {
    send,
    on,
    // Runs before any script of every page that loads afterwards.
    first: (source) => send('Page.addScriptToEvaluateOnNewDocument', { source }),
    async goto(url) {
      const done = new Promise((y) => {
        on['Page.loadEventFired'] = y;
      });
      await send('Page.navigate', { url });
      await done;
    },
    // Evaluates an expression (may be a promise) and returns its JSON value.
    async run(expression) {
      const r = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async close() {
      try {
        ws.close();
      } catch {
        /* gone */
      }
      proc.kill();
      await sleep(300);
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    },
  };
  on['Runtime.consoleAPICalled'] = (p) => {
    const t = p.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (p.type === 'error' || p.type === 'warning' || t.startsWith('[rig]'))
      console.log(`  page ${p.type}: ${t}`);
  };
  on['Runtime.exceptionThrown'] = (p) =>
    console.log(
      '  page exception:',
      p.exceptionDetails.exception?.description || p.exceptionDetails.text,
    );
  return page;
}
