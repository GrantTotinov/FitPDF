import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFObject,
  type PDFRef,
} from '@cantoo/pdf-lib';
import { fitSize } from './fit';
import { toJpeg } from './images';
import { withoutOrientation } from './jpeg';
import { closePdf, openPdf, renderPage } from './pdfjs';

/** How the result was made, gentlest first. */
export type Method = 'unchanged' | 'lossless' | 'images' | 'pages';
export interface Result {
  bytes: Uint8Array;
  size: number;
  method: Method;
}
export type Progress = (method: Method, page?: number, pages?: number) => void;

/** Photos inside the PDF, smallest first: [longest side in pixels, JPEG quality]. */
const IMAGE_LEVELS = [
  [500, 0.4],
  [600, 0.45],
  [700, 0.5],
  [850, 0.55],
  [1000, 0.6],
  [1200, 0.65],
  [1400, 0.7],
  [1600, 0.75],
  [2000, 0.8],
  [2400, 0.85],
] as const;
/** Whole pages as pictures, smallest first: [dots per inch, JPEG quality]. */
const PAGE_LEVELS = [
  [50, 0.3],
  [60, 0.35],
  [72, 0.4],
  [85, 0.45],
  [96, 0.5],
  [110, 0.55],
  [120, 0.6],
  [150, 0.6],
  [150, 0.75],
  [200, 0.8],
] as const;
/** Poster-sized pages get fewer dots per inch, so one page never needs more memory than this. */
const MAX_PAGE_PIXELS = 16e6;

const result = (bytes: Uint8Array, method: Method): Result => ({
  bytes,
  size: bytes.length,
  method,
});
const smaller = (a: Result, b: Result) => (b.size < a.size ? b : a);

/**
 * Gets a PDF under `target` bytes the gentlest way that works:
 * 1. save it again, compactly (nothing visible changes),
 * 2. shrink the photos inside it (text stays text),
 * 3. turn every page into a picture (text can no longer be selected).
 * Returns the first result that fits, or the smallest one it could make. `signal` stops it between
 * two photos or two pages.
 */
export async function compress(
  bytes: Uint8Array,
  target: number,
  progress: Progress,
  signal?: AbortSignal,
): Promise<Result> {
  let best = result(bytes, 'unchanged');
  if (best.size <= target) return best;

  progress('lossless');
  // password '': opens PDFs that are locked against editing but not against reading.
  const doc = await PDFDocument.load(bytes, { password: '', updateMetadata: false });
  best = smaller(best, result(await doc.save(), 'lossless'));
  if (best.size <= target) return best;

  const images = findImages(doc);
  if (images.length > 0) {
    progress('images');
    const shrunk = await fitSize(
      (level) => shrinkImages(doc, images, IMAGE_LEVELS[level - 1]!, signal),
      IMAGE_LEVELS.length,
      target,
    );
    best = smaller(best, shrunk);
    if (best.size <= target) return best;
  }

  return smaller(best, await rasterize(bytes, target, progress, signal));
}

interface Image {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
}

const N = PDFName.of;

/** Plain RGB or gray JPEG photos: the ones a browser can decode and save again safely. */
function findImages(doc: PDFDocument): Image[] {
  const { context } = doc;
  const images = context
    .enumerateIndirectObjects()
    .filter(
      (e): e is [PDFRef, PDFRawStream] =>
        e[1] instanceof PDFRawStream && e[1].dict.get(N('Subtype')) === N('Image'),
    );
  // Masks must keep their exact pixels and colors: leave anything used as one alone.
  const masks = new Set<PDFObject | undefined>(
    images.flatMap(([, s]) => [s.dict.get(N('SMask')), s.dict.get(N('Mask'))]),
  );
  const isJpeg = (filter?: PDFObject) =>
    filter === N('DCTDecode') ||
    (filter instanceof PDFArray && filter.size() === 1 && filter.get(0) === N('DCTDecode'));
  const isRgbOrGray = (cs?: PDFObject): boolean => {
    const value = cs && context.lookup(cs);
    if (value === N('DeviceRGB') || value === N('DeviceGray')) return true;
    if (!(value instanceof PDFArray) || value.get(0) !== N('ICCBased')) return false;
    const profile = context.lookup(value.get(1));
    const n = profile instanceof PDFRawStream && context.lookup(profile.dict.get(N('N')));
    return n instanceof PDFNumber && (n.asNumber() === 1 || n.asNumber() === 3);
  };
  const number = (stream: PDFRawStream, key: string) => {
    const value = context.lookup(stream.dict.get(N(key)));
    return value instanceof PDFNumber ? value.asNumber() : 0;
  };
  return images
    .filter(
      ([ref, s]) =>
        !masks.has(ref) &&
        isJpeg(context.lookup(s.dict.get(N('Filter')))) &&
        isRgbOrGray(s.dict.get(N('ColorSpace'))) &&
        !s.dict.has(N('Decode')) &&
        !s.dict.has(N('Mask')),
    )
    .map(([ref, stream]) => ({
      ref,
      stream,
      width: number(stream, 'Width'),
      height: number(stream, 'Height'),
    }))
    .filter((img) => img.width > 0 && img.height > 0);
}

/** Saves `doc` with every photo at most `side` pixels long, as JPEG `quality`. */
async function shrinkImages(
  doc: PDFDocument,
  images: Image[],
  [side, quality]: readonly [number, number],
  signal?: AbortSignal,
): Promise<Result> {
  for (const img of images) {
    signal?.throwIfAborted();
    const original = img.stream.getContents();
    const s = Math.min(1, side / Math.max(img.width, img.height));
    let stream = img.stream;
    try {
      // Viewers ignore EXIF inside a PDF, so the browser must too.
      const blob = new Blob([withoutOrientation(original).slice()], { type: 'image/jpeg' });
      const bitmap = await createImageBitmap(blob, {
        resizeWidth: Math.max(1, Math.round(img.width * s)),
        resizeHeight: Math.max(1, Math.round(img.height * s)),
        resizeQuality: 'high',
      });
      const jpeg = await toJpeg(bitmap, quality);
      const dict = img.stream.dict.clone(doc.context);
      dict.set(N('Width'), PDFNumber.of(bitmap.width));
      dict.set(N('Height'), PDFNumber.of(bitmap.height));
      bitmap.close();
      if (jpeg.length < original.length) {
        dict.set(N('ColorSpace'), N('DeviceRGB'));
        dict.set(N('BitsPerComponent'), PDFNumber.of(8));
        dict.set(N('Filter'), N('DCTDecode'));
        dict.delete(N('DecodeParms'));
        stream = PDFRawStream.of(dict, jpeg);
      }
    } catch {
      // The browser cannot decode this one (CMYK, damaged): it stays as it was.
    }
    doc.context.assign(img.ref, stream);
  }
  return result(await doc.save(), 'images');
}

/** Every page becomes one JPEG, at the same page size. */
async function rasterize(
  bytes: Uint8Array,
  target: number,
  progress: Progress,
  signal?: AbortSignal,
) {
  const view = await openPdf(bytes);
  try {
    // ponytail: renders every page again for each try (about 4 tries). Keeping the canvases
    // between tries would be faster but needs memory for every page at once.
    return await fitSize(
      async (level) => {
        const [dpi, quality] = PAGE_LEVELS[level - 1]!;
        const out = await PDFDocument.create({ updateMetadata: false });
        for (let n = 1; n <= view.numPages; n++) {
          signal?.throwIfAborted();
          progress('pages', n, view.numPages);
          const { canvas, width, height } = await renderPage(view, n, (w, h) =>
            Math.min(dpi / 72, Math.sqrt(MAX_PAGE_PIXELS / (w * h))),
          );
          const image = await out.embedJpg(await toJpeg(canvas, quality));
          canvas.width = 0; // frees the pixels now, not at garbage collection
          out.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
        }
        return result(await out.save(), 'pages');
      },
      PAGE_LEVELS.length,
      target,
    );
  } finally {
    await closePdf(view);
  }
}
