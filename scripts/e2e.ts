// End-to-end check of the built Chrome extension in Playwright's Chromium: real files go in through
// the file pickers, the downloaded PDFs are opened again with pdf-lib and checked.
// Test files are made on the spot (photos drawn in the page, PDFs built with pdf-lib), so this
// needs no fixtures and sends no traffic anywhere.
// Usage: pnpm e2e   (builds first; add --headed to watch, --screenshots for light/dark screenshots)
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Download, type Page } from 'playwright';
import { withExif } from '../test/exif.ts';

const results: string[] = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn();
    results.push(`PASS  ${name}`);
  } catch (err) {
    const lines = (err as Error).message.split('\n').filter((l) => l.trim());
    results.push(`FAIL  ${name}\n      ${lines.slice(0, 6).join('\n      ')}`);
  }
};

/** Pages with distinct widths, so their order can be read back from the result. */
async function textPdf(widths: number[], encrypt?: Parameters<PDFDocument['encrypt']>[0]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const width of widths) {
    doc.addPage([width, 500]).drawText(`Page ${width}`, { x: 20, y: 400, size: 24, font });
  }
  if (encrypt) doc.encrypt(encrypt);
  return Buffer.from(await doc.save());
}

/** A PDF of photos: JPEG images, the kind phones and scanners make. */
async function photoPdf(photos: Buffer[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const photo of photos) {
    const image = await doc.embedJpg(photo);
    const page = doc.addPage([595, 842]);
    page.drawImage(image, { x: 20, y: 200, width: 555, height: 416 });
    page.drawText('Signed application form', { x: 20, y: 780, size: 20, font });
  }
  return Buffer.from(await doc.save());
}

/** A PDF whose picture is not a JPEG (PNG, so Flate): only turning pages into pictures helps. */
async function pngPdf(png: Buffer, pages = 1) {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  for (let i = 0; i < pages; i++) {
    doc.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  }
  return Buffer.from(await doc.save());
}

const pdfFile = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/pdf', buffer });
const read = async (download: Download) => readFileSync((await download.path())!);
const widths = (doc: PDFDocument) => doc.getPages().map((p) => Math.round(p.getWidth()));
const turns = (doc: PDFDocument) => doc.getPages().map((p) => p.getRotation().angle);

const EXT = resolve('.output/chrome-mv3');
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'fitpdf-')), {
  channel: 'chromium',
  headless: !process.argv.includes('--headed'),
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const errors: string[] = [];
try {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const appUrl = `chrome-extension://${new URL(sw.url()).host}/app.html`;
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    // console.warn is how skipped files are logged on purpose.
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto(appUrl);

  // Photos drawn in the page: a gradient with noise, so JPEG cannot squeeze them to nothing.
  const image = async (w: number, h: number, type: string) =>
    Buffer.from(
      await page.evaluate(
        async ([w, h, type]) => {
          const canvas = new OffscreenCanvas(w, h);
          const ctx = canvas.getContext('2d')!;
          const gradient = ctx.createLinearGradient(0, 0, w, h);
          gradient.addColorStop(0, '#2a6f97');
          gradient.addColorStop(1, '#f4d35e');
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, w, h);
          const pixels = ctx.getImageData(0, 0, w, h);
          for (let i = 0; i < pixels.data.length; i += 4) {
            const n = (Math.random() - 0.5) * 60;
            for (let c = 0; c < 3; c++) pixels.data[i + c]! += n;
          }
          ctx.putImageData(pixels, 0, 0);
          ctx.fillStyle = '#000';
          ctx.font = `${Math.round(h / 8)}px sans-serif`;
          ctx.fillText(`${w} x ${h}`, w / 10, h / 2);
          const blob = await canvas.convertToBlob({ type, quality: 0.92 });
          return new Promise<string>((done) => {
            const reader = new FileReader();
            reader.onload = () => done(String(reader.result).split(',')[1]!);
            reader.readAsDataURL(blob);
          });
        },
        [w, h, type] as const,
      ),
      'base64',
    );

  const shots = process.argv.includes('--screenshots') ? '.output/screenshots' : undefined;
  const screenshot = async (p: Page, name: string) => {
    if (!shots) return;
    for (const scheme of ['light', 'dark'] as const) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.screenshot({ path: `${shots}/${name}-${scheme}.png`, fullPage: true });
    }
    await p.emulateMedia({ colorScheme: null });
  };
  const cards = (tool: string) => page.locator(`#${tool} .page`);
  const waitForCards = async (tool: string, n: number) =>
    page.waitForFunction(([tool, n]) => document.querySelectorAll(`#${tool} .page`).length === n, [
      tool,
      n,
    ] as const);
  const save = async (tool: string) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click(`#${tool} .make`),
    ]);
    return {
      name: download.suggestedFilename(),
      doc: await PDFDocument.load(await read(download)),
    };
  };

  await check('photos to PDF: EXIF turn, user turn, order, page size', async () => {
    await page.goto(`${appUrl}#photos`);
    const landscape = await image(1200, 800, 'image/jpeg');
    await page.setInputFiles('#photos input[type=file]', [
      // Stored landscape, but the camera says "turn 90° clockwise".
      { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(withExif(landscape, 6)) },
      { name: 'scan.png', mimeType: 'image/png', buffer: await image(300, 400, 'image/png') },
      { name: 'web.webp', mimeType: 'image/webp', buffer: await image(400, 300, 'image/webp') },
    ]);
    await waitForCards('photos', 3);
    await cards('photos').nth(1).locator('[data-action=rotate]').click(); // scan.png
    await cards('photos').nth(2).locator('[data-action=earlier]').click(); // web.webp to 2nd
    await screenshot(page, 'photos');
    const { name, doc } = await save('photos');
    assert.equal(name, 'IMG_0001.pdf');
    assert.equal(doc.getPageCount(), 3);
    // Playwright's browser is en-US, so the paper is Letter. Laid out for the stored pixels: the
    // JPEG and WebP are wide, the PNG tall.
    assert.deepEqual(widths(doc), [792, 792, 612]);
    assert.deepEqual(turns(doc), [90, 0, 90]);
  });

  await check('photos to PDF: "Compress it" opens the result in the compress tool', async () => {
    await page.click('#photos .shrink');
    await page.waitForURL(/#compress$/);
    await page.locator('#compress .file-info').getByText('IMG_0001.pdf').waitFor();
  });

  await check('merge: order, remove, rotate, drag, locked and broken files', async () => {
    await page.goto(`${appUrl}#merge`);
    await page.setInputFiles('#merge input[type=file]', [
      pdfFile('a.pdf', await textPdf([300, 310])),
      pdfFile('b.pdf', await textPdf([400, 410, 420])),
      pdfFile('locked.pdf', await textPdf([600], { userPassword: 'secret', ownerPassword: 'o' })),
      // Locked against editing only: opens without a password, so it can be merged.
      pdfFile('owner.pdf', await textPdf([500], { ownerPassword: 'owner' })),
      pdfFile('broken.pdf', Buffer.from('%PDF-1.7\nthis is not a pdf')),
    ]);
    await waitForCards('merge', 6);
    const skipped = await page.locator('#merge .skipped li').allTextContents();
    assert.deepEqual(skipped, [
      'locked.pdf is protected with a password, so it was not added.',
      'broken.pdf could not be opened, so it was not added.',
    ]);
    await cards('merge').nth(1).locator('[data-action=remove]').click(); // 310
    await cards('merge').nth(1).locator('[data-action=rotate]').click(); // 400
    // Drag owner.pdf (last) onto the left half of the first card.
    await cards('merge')
      .nth(4)
      .dragTo(cards('merge').nth(0), { targetPosition: { x: 5, y: 40 } });
    await page.waitForFunction(() => document.querySelectorAll('#merge .page canvas').length === 5);
    await screenshot(page, 'merge');
    const { name, doc } = await save('merge');
    assert.equal(name, 'owner-merged.pdf');
    assert.deepEqual(widths(doc), [500, 300, 400, 410, 420]);
    assert.deepEqual(turns(doc), [0, 0, 90, 0, 0]);
  });

  const compress = async (file: { name: string; mimeType: string; buffer: Buffer }, kb: string) => {
    await page.goto(`${appUrl}#compress`);
    await page.setInputFiles('#compress input[type=file]', [file]);
    await page.locator('#compress .file-info').waitFor();
    if (kb.endsWith('other')) {
      await page.check('#compress input[value=other]');
      await page.fill('#compress .custom-value', kb.split(' ')[0]!);
    } else {
      await page.locator('#compress .chip', { hasText: kb }).locator('input').check();
    }
    await page.click('#compress .go');
    await page.locator('#compress .result').waitFor({ timeout: 120_000 });
  };

  await check('compress: photos inside the PDF shrink to under 200 KB, text kept', async () => {
    const photos = await Promise.all([1, 2, 3].map(() => image(2400, 1800, 'image/jpeg')));
    const original = await photoPdf(photos);
    assert.ok(original.length > 1_500_000, `fixture is only ${original.length} bytes`);
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 120_000 }),
      compress(pdfFile('application.pdf', original), '200 KB'),
    ]);
    const bytes = await read(download);
    assert.equal(download.suggestedFilename(), 'application-200KB.pdf');
    assert.ok(bytes.length <= 200_000, `${bytes.length} bytes`);
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 3);
    assert.ok(bytes.includes('/Font'), 'text should stay text');
    assert.equal(await page.isVisible('#compress .warn'), false);
    assert.match(await page.locator('#compress .summary').innerText(), /^Done: .* is now .* KB\.$/);
    await screenshot(page, 'compress');
  });

  await check(
    'review prompt: shown after the third saved PDF, gone for good when dismissed',
    async () => {
      assert.equal(await page.isVisible('#review'), true);
      await page.click('#review-dismiss');
      await page.reload();
      await page.locator('#compress .presets input').first().waitFor({ state: 'attached' });
      assert.equal(await page.isVisible('#review'), false);
    },
  );

  await check('compress: Stop ends a long run', async () => {
    await page.goto(`${appUrl}#compress`);
    const original = await pngPdf(await image(1240, 1754, 'image/png'), 6);
    await page.setInputFiles('#compress input[type=file]', [pdfFile('long.pdf', original)]);
    await page.locator('#compress .file-info').waitFor();
    await page.locator('#compress .chip', { hasText: '50 KB' }).locator('input').check();
    await page.click('#compress .go');
    await page.locator('#compress .status', { hasText: 'Turning pages' }).waitFor();
    await page.click('#compress .stop');
    await page.locator('#compress .status', { hasText: 'Stopped.' }).waitFor();
    assert.equal(await page.isVisible('#compress .result'), false);
    assert.equal(await page.isEnabled('#compress .go'), true);
  });

  await check(
    'compress: pages become pictures when nothing else fits, with a warning',
    async () => {
      const original = await pngPdf(await image(1240, 1754, 'image/png'));
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 120_000 }),
        compress(pdfFile('scan.pdf', original), '100 KB'),
      ]);
      const bytes = await read(download);
      assert.ok(bytes.length <= 100_000, `${bytes.length} bytes`);
      const doc = await PDFDocument.load(bytes);
      assert.deepEqual(widths(doc), [595]);
      assert.equal(await page.isVisible('#compress .warn'), true);
    },
  );

  await check('compress: a file already under the target is left alone', async () => {
    await compress(pdfFile('small.pdf', await textPdf([300])), '2 MB');
    assert.match(await page.locator('#compress .summary').innerText(), /already under the limit/);
    assert.equal(await page.isVisible('#compress .save'), false);
  });

  await check('compress: an impossible target offers the smallest version', async () => {
    const original = await photoPdf(
      await Promise.all([1, 2, 3].map(() => image(2400, 1800, 'image/jpeg'))),
    );
    await compress(pdfFile('photo.pdf', original), '10 other');
    assert.match(
      await page.locator('#compress .summary').innerText(),
      /^Could not get it under 10 KB/,
    );
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#compress .save'),
    ]);
    assert.ok((await read(download)).length < original.length);
  });

  await check('choices are remembered after a reload', async () => {
    await page.goto(`${appUrl}#photos`);
    await page.reload();
    const png = { name: 'a.png', mimeType: 'image/png', buffer: await image(30, 40, 'image/png') };
    await page.setInputFiles('#photos input[type=file]', [png]);
    await waitForCards('photos', 1);
    await page.check('#photos input[value=letter]');
    await page.check('#photos input[value=small]');
    await page.reload();
    await page.setInputFiles('#photos input[type=file]', [png]);
    await waitForCards('photos', 1);
    assert.equal(await page.isChecked('#photos input[value=letter]'), true);
    assert.equal(await page.isChecked('#photos input[value=small]'), true);
    assert.equal(await page.isChecked('#merge input[value=letter]'), true);
    // The last target was 10 KB, typed in (the impossible target check).
    assert.equal(await page.isChecked('#compress input[value=other]'), true);
    assert.equal(await page.inputValue('#compress .custom-value'), '10');
    assert.equal(await page.inputValue('#compress .custom-unit'), 'KB');
  });

  await check('no errors in the console', async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  await ctx.close();
}

console.log(results.join('\n'));
if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
console.log(`\nAll ${results.length} checks passed (Chromium).`);
