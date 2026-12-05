import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees } from '@cantoo/pdf-lib';
import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildPdf, type Part } from '../src/lib/build';

/** Pages with distinct widths and one shared font. */
async function source(widths: number[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const w of widths) doc.addPage([w, 500]).drawText(String(w), { x: 10, y: 10, font });
  return PDFDocument.load(await doc.save());
}

/** A black RGB PNG of w x h pixels. */
function png(w: number, h: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header.set([8, 2], 8); // 8 bits, RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((w * 3 + 1) * h))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const page = (pdf: PDFDocument, index: number, turn = 0): Part => ({
  kind: 'page',
  pdf,
  index,
  turn,
});
const read = async (bytes: Uint8Array) => {
  const doc = await PDFDocument.load(bytes);
  return {
    doc,
    widths: doc.getPages().map((p) => Math.round(p.getWidth())),
    turns: doc.getPages().map((p) => p.getRotation().angle),
  };
};

describe('buildPdf', () => {
  it('puts pages from several PDFs in the chosen order', async () => {
    const a = await source([300, 310]);
    const b = await source([400]);
    const { widths } = await read(
      await buildPdf([page(a, 1), page(b, 0), page(a, 0)], 'a4', 'none'),
    );
    expect(widths).toEqual([310, 400, 300]);
  });

  it('copies what pages of one PDF share only once, even when they are apart', async () => {
    const a = await source([300, 310, 320]);
    const b = await source([400]);
    const { doc } = await read(await buildPdf([page(a, 2), page(b, 0), page(a, 0)], 'a4', 'none'));
    const fonts = doc.context
      .enumerateIndirectObjects()
      .filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Font'));
    expect(fonts).toHaveLength(2); // one from a, one from b
  });

  it('adds the user turn to the turn a page already has', async () => {
    const a = await source([300, 310]);
    a.getPage(1).setRotation(degrees(270));
    const { turns } = await read(await buildPdf([page(a, 0, 90), page(a, 1, 180)], 'a4', 'none'));
    expect(turns).toEqual([90, 90]);
  });

  it('lays out photos for their stored pixels and turns the page', async () => {
    const image = (w: number, h: number, exif: number, user: number): Part => ({
      kind: 'image',
      image: { bytes: png(w, h), png: true, turn: exif },
      turn: user,
    });
    const { doc, widths, turns } = await read(
      await buildPdf(
        [image(40, 30, 90, 0), image(30, 40, 0, 270), image(80, 60, 0, 90)],
        'a4',
        'small',
      ),
    );
    expect(widths).toEqual([842, 595, 842]);
    expect(turns).toEqual([90, 270, 90]);
    expect(doc.getPageCount()).toBe(3);
  });

  it('makes a page the size of the photo', async () => {
    const { doc } = await read(
      await buildPdf(
        [{ kind: 'image', image: { bytes: png(800, 600), png: true, turn: 0 }, turn: 0 }],
        'image',
        'none',
      ),
    );
    expect(doc.getPage(0).getSize()).toEqual({ width: 600, height: 450 });
  });
});
