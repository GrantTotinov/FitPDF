// Test files and the check runner shared by e2e.ts (Chromium, Edge) and e2e-firefox.ts.
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';

export function runner() {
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
  const finish = (label: string) => {
    console.log(results.join('\n'));
    if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
    console.log(`\nAll ${results.length} checks passed (${label}).`);
  };
  return { check, finish };
}

/** Pages with distinct widths, so their order can be read back from the result. */
export async function textPdf(widths: number[], encrypt?: Parameters<PDFDocument['encrypt']>[0]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const width of widths) {
    doc.addPage([width, 500]).drawText(`Page ${width}`, { x: 20, y: 400, size: 24, font });
  }
  if (encrypt) doc.encrypt(encrypt);
  return Buffer.from(await doc.save());
}

/** A PDF of photos: JPEG images, the kind phones and scanners make. */
export async function photoPdf(photos: Buffer[]) {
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
export async function pngPdf(png: Buffer, pages = 1) {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  for (let i = 0; i < pages; i++) {
    doc.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  }
  return Buffer.from(await doc.save());
}

export const widths = (doc: PDFDocument) => doc.getPages().map((p) => Math.round(p.getWidth()));
export const turns = (doc: PDFDocument) => doc.getPages().map((p) => p.getRotation().angle);

/**
 * Runs in the page: a photo as base64, a gradient with noise so JPEG cannot squeeze it to nothing.
 * Self-contained, because it is sent to the browser as source text.
 */
export async function drawImage([w, h, type]: readonly [number, number, string]) {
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
}
