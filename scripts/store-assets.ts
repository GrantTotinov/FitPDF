// Renders the toolbar icons (public/icon/*.png) and the store images (store/assets/) from
// store/icon.svg and real runs of the built extension. The sample documents are drawn on the spot.
// Usage: pnpm build:chrome && pnpm store:assets
import { PDFDocument, rgb, StandardFonts } from '@cantoo/pdf-lib';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

// Callbacks passed to page.evaluate run inside the extension page.
declare const browser: typeof import('wxt/browser').browser;

const OUT = 'store/assets';
const EXT = resolve('.output/chrome-mv3');
const ICON = readFileSync('store/icon.svg', 'utf8');

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { font-family: system-ui, 'Segoe UI', Roboto, sans-serif; color: #1b1f23; }
  .brand { background: linear-gradient(135deg, #0f766e, #134e4a); color: #fff; }
`;

async function render(page: Page, name: string, width: number, height: number, html: string) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>${BASE_CSS}</style>${html}`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`${OUT}/${name}.png  ${width} x ${height}`);
}

async function icon(page: Page, path: string, size: number, art = size, pad = 0) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}</style><div style="width:${art}px;height:${art}px;margin:${pad}px">${ICON}</div>`,
  );
  await page.screenshot({ path, omitBackground: true });
  console.log(`${path}  ${size} x ${size}`);
}

type Kind = 'form' | 'letter' | 'card';

/** Runs in the page: a photographed document on a desk, as a JPEG in base64. */
async function docPhoto([w, h, kind]: readonly [number, number, Kind]) {
  const canvas = new OffscreenCanvas(w, h);
  const g = canvas.getContext('2d')!;
  const desk = g.createLinearGradient(0, 0, w, h);
  desk.addColorStop(0, '#a47551');
  desk.addColorStop(1, '#6b4429');
  g.fillStyle = desk;
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(kind === 'letter' ? 0.025 : -0.018);
  const card = kind === 'card';
  const pw = card ? w * 0.7 : w * 0.8;
  const ph = card ? pw * 0.63 : Math.min(pw * 1.414, h * 0.9);
  const x = -pw / 2;
  const y = -ph / 2;
  g.shadowColor = 'rgba(0,0,0,.45)';
  g.shadowBlur = w / 40;
  g.fillStyle = card ? '#e0f2fe' : '#fbfaf7';
  g.fillRect(x, y, pw, ph);
  g.shadowBlur = 0;
  g.fillStyle = kind === 'form' ? '#1e3a8a' : kind === 'letter' ? '#9f1239' : '#0369a1';
  g.fillRect(x + pw * 0.07, y + ph * 0.06, pw * 0.86, ph * (card ? 0.14 : 0.05));
  g.fillStyle = '#fff';
  g.font = `bold ${Math.round(ph * (card ? 0.08 : 0.028))}px sans-serif`;
  const title = { form: 'APPLICATION FORM', letter: 'Certificate', card: 'STUDENT ID' }[kind];
  g.fillText(title, x + pw * 0.1, y + ph * (card ? 0.16 : 0.098));
  if (card) {
    g.fillStyle = '#94a3b8';
    g.fillRect(x + pw * 0.07, y + ph * 0.3, pw * 0.25, ph * 0.55);
  }
  g.fillStyle = '#9ca3af';
  const left = x + pw * (card ? 0.38 : 0.1);
  for (let i = 0; i < (card ? 5 : 22); i++) {
    const width = (card ? 0.5 : 0.8) * pw * (0.55 + 0.45 * Math.abs(Math.sin(i * 7.3)));
    g.fillRect(left, y + ph * (card ? 0.34 : 0.17) + i * ph * 0.033, width, ph * 0.011);
  }
  if (!card) {
    g.strokeStyle = '#1d4ed8';
    g.lineWidth = w / 300;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const sx = x + pw * (0.55 + i * 0.008);
      const sy = y + ph * 0.92 + Math.sin(i * 0.9) * ph * 0.012;
      if (i) g.lineTo(sx, sy);
      else g.moveTo(sx, sy);
    }
    g.stroke();
  }
  g.restore();
  // Camera noise: real photos are big, which is the point of compressing them.
  const pixels = g.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    for (let c = 0; c < 3; c++) pixels.data[i + c]! += n;
  }
  g.putImageData(pixels, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  return new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1]!);
    reader.readAsDataURL(blob);
  });
}

const SENTENCES = [
  'Please fill in every field in capital letters and sign at the bottom of the page.',
  'Attach a copy of your identity document and a recent photograph.',
  'Applications must be received before the closing date to be considered.',
  'The documents you upload are checked within ten working days.',
];

/** A typed document: heading band, lines of text, page numbers. */
async function samplePdf(title: string, pages: number, color: [number, number, number]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let p = 1; p <= pages; p++) {
    const page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 50, y: 752, width: 495, height: 46, color: rgb(...color) });
    page.drawText(title, { x: 66, y: 768, size: 20, font: bold, color: rgb(1, 1, 1) });
    for (let i = 0; i < 30; i++) {
      const line = SENTENCES[(i + p) % SENTENCES.length]!;
      page.drawText(line, { x: 60, y: 710 - i * 20, size: 11, font });
    }
    page.drawText(`${p} / ${pages}`, { x: 280, y: 40, size: 10, font });
  }
  return Buffer.from(await doc.save());
}

/** A scan: one photo per page, filling the page. */
async function scanPdf(photos: Buffer[]) {
  const doc = await PDFDocument.create();
  for (const photo of photos) {
    const image = await doc.embedJpg(photo);
    doc.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  }
  return Buffer.from(await doc.save());
}

const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });

mkdirSync(OUT, { recursive: true });
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'fitpdf-')), {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
try {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const app = `chrome-extension://${new URL(sw.url()).host}/app.html`;
  const page = await ctx.newPage();
  await page.emulateMedia({ colorScheme: 'light' });

  for (const size of [16, 32, 48, 128]) await icon(page, `public/icon/${size}.png`, size);
  // Chrome Web Store icon: 96 x 96 artwork inside 128 x 128 with transparent padding.
  await icon(page, `${OUT}/store-icon-128.png`, 128, 96, 16);
  await icon(page, `${OUT}/edge-logo-300.png`, 300);

  // Raw captures of the extension's page, footer hidden.
  await page.setViewportSize({ width: 980, height: 900 });
  await page.goto(app);
  await page.evaluate(() => browser.storage.local.set({ reviewPromptDismissed: true }));
  const photo = async (w: number, h: number, kind: Kind) =>
    Buffer.from(await page.evaluate(docPhoto, [w, h, kind] as const), 'base64');
  const capture = async () => {
    await page.addStyleTag({ content: '.foot { display: none }' });
    await page.waitForTimeout(400);
    return page.screenshot({ fullPage: true });
  };

  await page.goto(`${app}#photos`);
  await page.setInputFiles('#photos input[type=file]', [
    file('IMG_2041.jpg', 'image/jpeg', await photo(900, 1200, 'form')),
    file('IMG_2042.jpg', 'image/jpeg', await photo(900, 1200, 'letter')),
    file('IMG_2043.jpg', 'image/jpeg', await photo(1200, 900, 'card')),
    file('IMG_2044.jpg', 'image/jpeg', await photo(900, 1200, 'form')),
  ]);
  await page.waitForFunction(() => document.querySelectorAll('#photos .page').length === 4);
  const photosShot = await capture();

  await page.goto(`${app}#merge`);
  await page.setInputFiles('#merge input[type=file]', [
    file(
      'application.pdf',
      'application/pdf',
      await samplePdf('Application form', 2, [0.12, 0.23, 0.54]),
    ),
    file(
      'certificate.pdf',
      'application/pdf',
      await samplePdf('Certificate', 1, [0.62, 0.07, 0.22]),
    ),
    file('id-card.jpg', 'image/jpeg', await photo(1200, 900, 'card')),
  ]);
  await page.waitForFunction(
    () => document.querySelectorAll('#merge .page canvas, #merge .page img').length === 4,
  );
  const mergeShot = await capture();

  await page.goto(`${app}#compress`);
  const scan = await scanPdf(await Promise.all([1, 2, 3].map(() => photo(1654, 2339, 'form'))));
  await page.setInputFiles('#compress input[type=file]', [
    file('application-scan.pdf', 'application/pdf', scan),
  ]);
  await page.locator('#compress .file-info').waitFor();
  await page.locator('#compress .chip', { hasText: '200 KB' }).locator('input').check();
  await page.click('#compress .go');
  await page.locator('#compress .result').waitFor({ timeout: 120_000 });
  const compressShot = await capture();

  const caption = (title: string, sub: string) =>
    `<h1 style="font-size:46px;line-height:1.15">${title}</h1><p style="font-size:22px;opacity:.88;margin-top:18px;line-height:1.45">${sub}</p>`;
  const slide = (title: string, sub: string, shot: Buffer) =>
    `<div class="brand" style="height:800px;display:flex;align-items:center;gap:60px;padding:0 60px">
      <div style="max-width:460px">${caption(title, sub)}</div>
      <div style="width:640px;max-height:640px;overflow:hidden;border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.35);background:#fff"><img src="data:image/png;base64,${shot.toString('base64')}" style="width:100%;display:block"></div>
    </div>`;

  await render(
    page,
    '1-compress',
    1280,
    800,
    slide(
      'Compress a PDF to the size a form asks for.',
      '200 KB, 1 MB or your own number. Text stays text whenever possible, and you see the result before you upload it.',
      compressShot,
    ),
  );
  await render(
    page,
    '2-photos',
    1280,
    800,
    slide(
      'Photos to PDF, the right way up.',
      'Put phone photos and scans in order, turn them, and choose A4, Letter or the size of the photo.',
      photosShot,
    ),
  );
  await render(
    page,
    '3-merge',
    1280,
    800,
    slide(
      'Merge PDFs and photos into one file.',
      'See every page, drag to change the order, turn or remove pages, then save one PDF.',
      mergeShot,
    ),
  );
  await render(
    page,
    '4-privacy',
    1280,
    800,
    `<div class="brand" style="height:800px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:28px">
      <div style="width:120px;height:120px">${ICON}</div>
      <h1 style="font-size:56px">Your files never leave your computer.</h1>
      <p style="font-size:28px;opacity:.9">No upload. No account. No limits. Open source.</p>
    </div>`,
  );

  const tile = (w: number, h: number, scale: number) => `
    <div class="brand" style="width:${w}px;height:${h}px;display:flex;align-items:center;gap:${24 * scale}px;padding:0 ${32 * scale}px">
      <div style="width:${96 * scale}px;height:${96 * scale}px;flex:none">${ICON}</div>
      <div><h1 style="font-size:${40 * scale}px">FitPDF</h1>
      <p style="font-size:${17 * scale}px;margin-top:${8 * scale}px;opacity:.92;line-height:1.35">Photos to PDF, merge PDF, compress PDF to the size you need</p></div>
    </div>`;
  await render(page, 'promo-small-440x280', 440, 280, tile(440, 280, 1));
  await render(page, 'promo-marquee-1400x560', 1400, 560, tile(1400, 560, 2.4));
} finally {
  await ctx.close();
}
