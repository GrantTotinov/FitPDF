import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';

// PDF.js and its decoders ship inside the extension (copied by wxt.config.ts): nothing is fetched
// from the internet.
const BASE = browser.runtime.getURL('/') + 'pdfjs/';
GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs';

/** Thrown for a PDF that needs a password to open. */
export const isPasswordError = (err: unknown) =>
  (err as { name?: string } | null)?.name === 'PasswordException';

export function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  return getDocument({
    data: bytes.slice(), // PDF.js moves the buffer to its worker
    cMapUrl: BASE + 'cmaps/',
    standardFontDataUrl: BASE + 'standard_fonts/',
    wasmUrl: BASE + 'wasm/',
    iccUrl: BASE + 'iccs/',
  }).promise;
}

/**
 * Draws page `n` (from 1), turned the way the PDF says. `scale` gets the page size in points
 * (1/72 inch), which is returned too.
 */
export async function renderPage(
  doc: PDFDocumentProxy,
  n: number,
  scale: (width: number, height: number) => number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const page = await doc.getPage(n);
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: scale(width, height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  // 'print': the page as it prints, which is what a copy as pictures should be. Display
  // rendering waits for animation frames, which stop while the tab is in the background.
  await page.render({ canvas, viewport, intent: 'print' }).promise;
  page.cleanup();
  return { canvas, width, height };
}

/** A small picture of page `n`, about `px` CSS pixels on its longest side. */
export const thumbnail = async (doc: PDFDocumentProxy, n: number, px: number) =>
  (await renderPage(doc, n, (w, h) => (px * devicePixelRatio) / Math.max(w, h))).canvas;

/** Frees the document and its worker memory. */
export const closePdf = (doc: PDFDocumentProxy) => doc.loadingTask.destroy();
