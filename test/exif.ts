/** A copy of `jpeg` with an EXIF block holding only the orientation, right after the start. */
export function withExif(jpeg: Uint8Array, orientation: number, little = false): Uint8Array {
  const segment = new Uint8Array(36);
  const v = new DataView(segment.buffer);
  v.setUint16(0, 0xffe1); // APP1
  v.setUint16(2, 34); // length, without the marker
  segment.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4); // "Exif\0\0"
  const tiff = 10;
  v.setUint16(tiff, little ? 0x4949 : 0x4d4d);
  v.setUint16(tiff + 2, 42, little);
  v.setUint32(tiff + 4, 8, little); // first IFD right after the header
  v.setUint16(tiff + 8, 1, little); // one entry
  v.setUint16(tiff + 10, 0x0112, little); // orientation
  v.setUint16(tiff + 12, 3, little); // SHORT
  v.setUint32(tiff + 14, 1, little);
  v.setUint16(tiff + 18, orientation, little);
  v.setUint32(tiff + 22, 0, little); // no next IFD
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2));
  out.set(segment, 2);
  out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}
