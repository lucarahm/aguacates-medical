// Renders src/scene/dev/waiting-room.html in headless Chromium and writes public/scene/queue.webp.
// Start the web dev server first (bun run dev). Needs chromium and ImageMagick (magick) on the PATH.
// Usage: bun packages/aguacate-web/src/scene/dev/render-waiting-room.mjs [output.webp]
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const output = resolve(process.argv[2] ?? join(web, 'public/scene/queue.webp'));
const page = process.env.WAITING_ROOM_URL ?? 'http://127.0.0.1:5173/src/scene/dev/waiting-room.html';
const port = 9333;
const work = mkdtempSync(join(tmpdir(), 'waiting-room-'));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Calls `probe` every `interval` ms until it returns a truthy value, or gives up after `tries` calls. */
const poll = async (probe, interval, tries) => {
  await wait(interval);
  const value = await probe();
  return value || tries <= 1 ? value : poll(probe, interval, tries - 1);
};

const browser = spawn(
  process.env.CHROMIUM ?? 'chromium',
  [
    '--headless',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(work, 'profile')}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

try {
  const target = await poll(
    () =>
      fetch(`http://127.0.0.1:${port}/json/list`)
        .then((response) => response.json())
        .then((targets) => targets.find((entry) => entry.type === 'page'))
        .catch(() => undefined),
    200,
    50,
  );
  if (!target) {
    throw new Error('Chromium did not start');
  }

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let nextId = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown' || (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error')) {
      console.error('page:', JSON.stringify(message.params).slice(0, 400));
    }
    pending.get(message.id)?.(message);
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      nextId += 1;
      pending.set(nextId, done);
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;

  await send('Runtime.enable');
  await send('Page.navigate', { url: `${page}?w=2880&h=1800` });
  const ready = await poll(async () => (await evaluate('document.documentElement.dataset.ready')) === 'true', 500, 480);
  if (!ready) {
    throw new Error('The waiting room did not render within 4 minutes');
  }
  const png = await evaluate("document.querySelector('canvas').toDataURL('image/png')");
  socket.close();
  const frame = join(work, 'frame.png');
  writeFileSync(frame, Buffer.from(png.split(',')[1], 'base64'));
  const convert = spawnSync('magick', [frame, '-quality', '88', '-define', 'webp:method=6', output], { stdio: 'inherit' });
  if (convert.status !== 0) {
    throw new Error('ImageMagick could not write the WebP file');
  }
  process.stdout.write(`Wrote ${output}\n`);
} finally {
  browser.kill();
  await wait(300);
  rmSync(work, { recursive: true, force: true });
}
