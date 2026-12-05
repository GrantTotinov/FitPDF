import { degrees, PDFDocument, type PDFPage } from '@cantoo/pdf-lib';
import { placeImage, type Margin, type PageSize } from './layout';

/** An image ready for pdf-lib, which takes JPEG and PNG only. */
export interface PreparedImage {
  bytes: Uint8Array;
  png: boolean;
  /** Clockwise turn the photo needs to stand upright (from EXIF). */
  turn: number;
}

export type Part =
  | { kind: 'page'; pdf: PDFDocument; index: number; turn: number }
  | { kind: 'image'; image: PreparedImage; turn: number };

type PagePart = Extract<Part, { kind: 'page' }>;

const normalize = (angle: number) => ((angle % 360) + 360) % 360;

/** One PDF from pages of other PDFs and images, in order. `turn` is the user's extra rotation. */
export async function buildPdf(parts: Part[], size: PageSize, margin: Margin): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });

  // One copy call per source PDF, so fonts and images its pages share are copied once.
  const bySource = new Map<PDFDocument, PagePart[]>();
  for (const p of parts)
    if (p.kind === 'page') bySource.set(p.pdf, [...(bySource.get(p.pdf) ?? []), p]);
  const copied = new Map<PagePart, PDFPage>();
  for (const [pdf, list] of bySource) {
    const pages = await out.copyPages(
      pdf,
      list.map((p) => p.index),
    );
    list.forEach((p, i) => copied.set(p, pages[i]!));
  }

  for (const p of parts) {
    if (p.kind === 'page') {
      const page = out.addPage(copied.get(p)!);
      page.setRotation(degrees(normalize(page.getRotation().angle + p.turn)));
      continue;
    }
    const { bytes, png, turn } = p.image;
    const image = png ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    // The page is laid out for the stored pixels, then the whole page turns.
    const at = placeImage(image.width, image.height, size, margin);
    const page = out.addPage([at.width, at.height]);
    page.drawImage(image, { x: at.x, y: at.y, width: at.w, height: at.h });
    page.setRotation(degrees(normalize(turn + p.turn)));
  }
  return out.save();
}
