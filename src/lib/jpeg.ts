/** Where the EXIF orientation value sits in a JPEG, if it has one. */
function orientationAt(bytes: Uint8Array): { at: number; little: boolean } | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (v.getUint16(0) !== 0xffd8) return;
    for (let i = 2; ;) {
      const marker = v.getUint16(i);
      // Headers end at the image data (start of scan).
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return;
      if (marker === 0xffe1 && v.getUint32(i + 4) === 0x45786966 /* "Exif" */) {
        const tiff = i + 10;
        const little = v.getUint16(tiff) === 0x4949; // "II"
        const ifd = tiff + v.getUint32(tiff + 4, little);
        for (let k = 0, n = v.getUint16(ifd, little); k < n; k++) {
          const entry = ifd + 2 + k * 12;
          if (v.getUint16(entry, little) === 0x0112) return { at: entry + 8, little };
        }
        return;
      }
      i += 2 + v.getUint16(i + 2);
    }
  } catch {
    return; // RangeError: cut off or not a JPEG
  }
}

/** EXIF orientation 1 to 8 (1 = upright, also when there is none). */
export function jpegOrientation(bytes: Uint8Array): number {
  const o = orientationAt(bytes);
  if (!o) return 1;
  const value = new DataView(bytes.buffer, bytes.byteOffset).getUint16(o.at, o.little);
  return value >= 1 && value <= 8 ? value : 1;
}

/**
 * A copy that says "upright": PDF viewers ignore EXIF, so the turn goes on the page instead, and
 * browsers that honor EXIF must not turn the picture a second time.
 */
export function withoutOrientation(bytes: Uint8Array): Uint8Array {
  const o = orientationAt(bytes);
  if (!o) return bytes;
  const copy = bytes.slice();
  new DataView(copy.buffer).setUint16(o.at, 1, o.little);
  return copy;
}

/** Clockwise page turn for the orientations that only rotate. Mirrored ones are not listed. */
export const EXIF_TURNS: Partial<Record<number, number>> = { 1: 0, 3: 180, 6: 90, 8: 270 };
