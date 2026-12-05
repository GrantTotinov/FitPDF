import type { PreparedImage } from './build';
import { EXIF_TURNS, jpegOrientation, withoutOrientation } from './jpeg';

/** Draws on white (transparent parts would turn black) and saves as JPEG. */
export async function toJpeg(
  source: ImageBitmap | HTMLCanvasElement,
  quality: number,
): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(source.width, source.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * PNG and upright or turned JPEG photos go into the PDF as they are (no quality loss). Other
 * formats (WebP, GIF, BMP, AVIF) and mirrored photos are redrawn as JPEG.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.type === 'image/png') return { bytes, png: true, turn: 0 };
  if (file.type === 'image/jpeg') {
    const turn = EXIF_TURNS[jpegOrientation(bytes)];
    if (turn !== undefined) return { bytes: withoutOrientation(bytes), png: false, turn };
  }
  // ponytail: redrawn at quality 0.92, a small loss. Lossless WebP/GIF could go in as PNG.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return { bytes: await toJpeg(bitmap, 0.92), png: false, turn: 0 };
  } finally {
    bitmap.close();
  }
}
