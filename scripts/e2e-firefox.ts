// End-to-end check of the built Firefox extension in the installed Firefox, over WebDriver BiDi
// (Node's built-in WebSocket, no extra dependency). Files go into the pickers through a
// DataTransfer, the downloaded PDFs are read back from the profile's download folder.
// Drag to reorder and Stop are covered by the Chromium run only: they are plain DOM code.
// Usage: pnpm e2e:firefox   (needs Firefox; set FIREFOX to its path if it is not the default)
import { PDFDocument } from '@cantoo/pdf-lib';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withExif } from '../test/exif.ts';
import { drawImage, photoPdf, pngPdf, runner, textPdf, turns, widths } from './fixtures.ts';

const FIREFOX =
  process.env.FIREFOX ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Mozilla Firefox/firefox.exe'
    : process.platform === 'darwin'
      ? '/Applications/Firefox.app/Contents/MacOS/firefox'
      : 'firefox');
const EXT = resolve('.output/firefox-mv3');
const ID = 'fitpdf@granttotinov';
// A fixed internal UUID, so the test knows the moz-extension:// address of the app page.
const UUID = '3f6b2c1d-8e4a-4c7b-9d2e-5a1f0b6c7d8e';
const APP = `moz-extension://${UUID}/app.html`;

const { check, finish } = runner();

const profile = mkdtempSync(join(tmpdir(), 'fitpdf-ff-'));
const downloads = join(profile, 'downloads');
mkdirSync(downloads);
const prefs: Record<string, unknown> = {
  'extensions.webextensions.uuids': JSON.stringify({ [ID]: UUID }),
  'browser.download.dir': downloads,
  'browser.download.folderList': 2,
  'browser.download.useDownloadDir': true,
  'browser.download.always_ask_before_handling_new_types': false,
  'browser.shell.checkDefaultBrowser': false,
  'browser.startup.homepage_override.mstone': 'ignore',
  'datareporting.policy.dataSubmissionEnabled': false,
  'toolkit.telemetry.reportingpolicy.firstRun': false,
  'app.update.disabledForTesting': true,
  // English UI and en-US paper (Letter), as in the Chromium run.
  'intl.locale.requested': 'en-US',
  'intl.accept_languages': 'en-US',
};
writeFileSync(
  join(profile, 'user.js'),
  Object.entries(prefs)
    .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
    .join('\n'),
);

const firefox = spawn(
  FIREFOX,
  ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0'],
  {
    stdio: ['ignore', 'ignore', 'pipe'],
    // Lets BiDi run scripts in moz-extension:// pages. Only this throwaway test instance.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  },
);
const wsUrl = await new Promise<string>((resolveUrl, reject) => {
  let log = '';
  const timer = setTimeout(
    () => reject(new Error(`no BiDi address from Firefox:\n${log}`)),
    30_000,
  );
  firefox.stderr.on('data', (chunk: Buffer) => {
    log += chunk;
    const match = /WebDriver BiDi listening on (ws:\/\/\S+)/.exec(log);
    if (match) {
      clearTimeout(timer);
      resolveUrl(`${match[1]}/session`);
    }
  });
  firefox.on('exit', (code) => reject(new Error(`Firefox exited (${code}):\n${log}`)));
});

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let nextId = 1;
let context: string | undefined;
const errors: string[] = [];
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(String(data));
  if (msg.method === 'log.entryAdded') {
    // console.warn is how skipped files are logged on purpose.
    const { level, text, source } = msg.params;
    if (level === 'error' && source?.context === context) errors.push(text);
    return;
  }
  const waiter = pending.get(msg.id);
  if (!waiter) return;
  pending.delete(msg.id);
  if (msg.type === 'error') waiter.reject(new Error(`${msg.error}: ${msg.message}`));
  else waiter.resolve(msg.result);
};
const bidi = <T = Record<string, unknown>>(method: string, params: object = {}) =>
  new Promise<T>((res, rej) => {
    const id = nextId++;
    pending.set(id, { resolve: res as (v: unknown) => void, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

try {
  await bidi('session.new', { capabilities: {} });
  await bidi('session.subscribe', { events: ['log.entryAdded'] });
  await bidi('webExtension.install', { extensionData: { type: 'path', path: EXT } });
  // BiDi may not navigate to moz-extension:// pages, but FitPDF opens its page on install.
  for (let i = 0; i < 50 && !context; i++) {
    const { contexts } = await bidi<{ contexts: { context: string; url: string }[] }>(
      'browsingContext.getTree',
    );
    context = contexts.find((c) => c.url.startsWith(APP))?.context;
    if (!context) await sleep(100);
  }
  assert.ok(context, 'the app page did not open on install');

  /** Runs `fn(arg)` in the app page and returns its JSON result. */
  const run = async <T>(fn: string, arg: unknown = null): Promise<T> => {
    const { result, exceptionDetails } = await bidi<{
      result?: { value?: string };
      exceptionDetails?: { text: string };
    }>('script.evaluate', {
      expression: `(async () => JSON.stringify(await (${fn})(${JSON.stringify(arg)})))()`,
      target: { context },
      awaitPromise: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return JSON.parse(result?.value ?? 'null') as T;
  };
  const until = async (fn: string, arg: unknown = null, ms = 120_000) => {
    for (const end = Date.now() + ms; !(await run<boolean>(fn, arg)); await sleep(100)) {
      if (Date.now() > end) throw new Error(`timed out waiting for ${fn}`);
    }
  };
  const click = (selector: string) => run(`(s) => document.querySelector(s).click()`, selector);
  const text = (selector: string) =>
    run<string>(`(s) => document.querySelector(s)?.textContent ?? ''`, selector);
  const visible = (selector: string) =>
    run<boolean>(`(s) => !!document.querySelector(s)?.checkVisibility()`, selector);
  const cards = (tool: string) =>
    run<number>(`(t) => document.querySelectorAll('#' + t + ' .page').length`, tool);

  const image = async (w: number, h: number, type: string) =>
    Buffer.from(await run<string>(drawImage.toString(), [w, h, type]), 'base64');
  type Picked = { name: string; type: string; buffer: Buffer };
  const pdfFile = (name: string, buffer: Buffer): Picked => ({
    name,
    type: 'application/pdf',
    buffer,
  });
  /** Puts files into a file input, as the picker would. */
  const pick = async (tool: string, files: Picked[]) => {
    await run(`(t) => { location.hash = t; }`, tool);
    await run(
      `([tool, files]) => {
        const transfer = new DataTransfer();
        for (const f of files) transfer.items.add(new File([Uint8Array.fromBase64(f.data)], f.name, { type: f.type }));
        const input = document.querySelector('#' + tool + ' input[type=file]');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }`,
      [tool, files.map((f) => ({ name: f.name, type: f.type, data: f.buffer.toString('base64') }))],
    );
  };
  /** The next finished file in the download folder. */
  const downloaded = async (ms = 120_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      const done = readdirSync(downloads).filter((f) => !f.endsWith('.part'));
      if (done.length && !readdirSync(downloads).some((f) => f.endsWith('.part'))) {
        await sleep(200); // let Firefox close the file
        const name = done[0]!;
        const bytes = readFileSync(join(downloads, name));
        rmSync(join(downloads, name));
        return { name, bytes };
      }
    }
    throw new Error('nothing was downloaded');
  };

  await check('photos to PDF: EXIF turn, order, page size, WebP redrawn', async () => {
    const landscape = await image(1200, 800, 'image/jpeg');
    await pick('photos', [
      { name: 'IMG_0001.jpg', type: 'image/jpeg', buffer: Buffer.from(withExif(landscape, 6)) },
      { name: 'scan.png', type: 'image/png', buffer: await image(300, 400, 'image/png') },
      { name: 'web.webp', type: 'image/webp', buffer: await image(400, 300, 'image/webp') },
    ]);
    await until(`() => document.querySelectorAll('#photos .page').length === 3`);
    await click('#photos .make');
    const { name, bytes } = await downloaded();
    assert.equal(name, 'IMG_0001.pdf');
    const doc = await PDFDocument.load(bytes);
    assert.deepEqual(widths(doc), [792, 612, 792]);
    assert.deepEqual(turns(doc), [90, 0, 0]);
  });

  await check('merge: thumbnails, order, remove, locked and broken files', async () => {
    await pick('merge', [
      pdfFile('a.pdf', await textPdf([300, 310])),
      pdfFile('b.pdf', await textPdf([400, 410, 420])),
      pdfFile('locked.pdf', await textPdf([600], { userPassword: 'secret', ownerPassword: 'o' })),
      pdfFile('owner.pdf', await textPdf([500], { ownerPassword: 'owner' })),
      pdfFile('broken.pdf', Buffer.from('%PDF-1.7\nthis is not a pdf')),
    ]);
    // Every card gets a PDF.js thumbnail: the worker and decoders load in Firefox.
    await until(`() => document.querySelectorAll('#merge .page canvas').length === 6`);
    await until(`() => document.querySelectorAll('#merge .skipped li').length === 2`);
    assert.deepEqual(
      await run(
        `() => [...document.querySelectorAll('#merge .skipped li')].map((l) => l.textContent)`,
      ),
      [
        'locked.pdf is protected with a password, so it was not added.',
        'broken.pdf could not be opened, so it was not added.',
      ],
    );
    await click('#merge .page:nth-child(2) [data-action=remove]'); // 310
    await click('#merge .page:nth-child(2) [data-action=rotate]'); // 400
    assert.equal(await cards('merge'), 5);
    await click('#merge .make');
    const { name, bytes } = await downloaded();
    assert.equal(name, 'a-merged.pdf');
    const doc = await PDFDocument.load(bytes);
    assert.deepEqual(widths(doc), [300, 400, 410, 420, 500]);
    assert.deepEqual(turns(doc), [0, 90, 0, 0, 0]);
  });

  const compress = async (file: Picked, bytes: number) => {
    await pick('compress', [file]);
    await until(
      `(name) => document.querySelector('#compress .file-info').textContent.includes(name)`,
      file.name,
    );
    await click(`#compress input[value="${bytes}"]`);
    await click('#compress .go');
    try {
      await until(`() => !document.querySelector('#compress .result').hidden`);
    } catch (err) {
      throw new Error(`${(err as Error).message}; status: ${await text('#compress .status')}`, {
        cause: err,
      });
    }
  };

  await check('compress: photos inside the PDF shrink to under 200 KB, text kept', async () => {
    const photos = await Promise.all([1, 2, 3].map(() => image(2400, 1800, 'image/jpeg')));
    const original = await photoPdf(photos);
    assert.ok(original.length > 1_500_000, `fixture is only ${original.length} bytes`);
    await compress(pdfFile('application.pdf', original), 200_000);
    const { name, bytes } = await downloaded();
    assert.equal(name, 'application-200KB.pdf');
    assert.ok(bytes.length <= 200_000, `${bytes.length} bytes`);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 3);
    assert.ok(bytes.includes('/Font'), 'text should stay text');
    assert.equal(await visible('#compress .warn'), false);
    assert.match(await text('#compress .summary'), /^Done: .* is now .* KB\.$/);
  });

  await check(
    'compress: pages become pictures, with a warning, also in a background tab',
    async () => {
      // People switch tabs during a long run: the work must not wait for the tab to be seen again.
      await bidi('browsingContext.create', { type: 'tab' });
      assert.equal(await run(`() => document.visibilityState`), 'hidden');
      await compress(
        pdfFile('scan.pdf', await pngPdf(await image(1240, 1754, 'image/png'))),
        100_000,
      );
      const { name, bytes } = await downloaded();
      assert.equal(name, 'scan-100KB.pdf');
      assert.ok(bytes.length <= 100_000, `${bytes.length} bytes`);
      assert.deepEqual(widths(await PDFDocument.load(bytes)), [595]);
      assert.equal(await visible('#compress .warn'), true);
      assert.equal(await run(`() => document.querySelectorAll('.preview canvas').length`), 1);
    },
  );

  await check('the last target is remembered (storage.sync)', async () => {
    const { settings } = await run<{ settings: { target: number } }>(
      `() => browser.storage.sync.get('settings')`,
    );
    assert.equal(settings.target, 100_000);
  });

  await check('no errors in the console', async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  ws.close();
  firefox.kill();
  await sleep(500); // let Firefox release the profile
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}

finish('Firefox');
