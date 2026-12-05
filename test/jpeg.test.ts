import { describe, expect, it } from 'vitest';
import { jpegOrientation, withoutOrientation } from '../src/lib/jpeg';
import { withExif } from './exif';

// Start of image, a JFIF header, start of scan: enough for the parser.
const PLAIN = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02, 0x00, 0x00, 0xff, 0xd9,
]);

describe('jpegOrientation', () => {
  it.each([1, 3, 6, 8, 2, 5])('reads orientation %i, big and little endian', (o) => {
    expect(jpegOrientation(withExif(PLAIN, o))).toBe(o);
    expect(jpegOrientation(withExif(PLAIN, o, true))).toBe(o);
  });

  it('is upright without EXIF, for other files and for cut-off files', () => {
    expect(jpegOrientation(PLAIN)).toBe(1);
    expect(jpegOrientation(new TextEncoder().encode('%PDF-1.7'))).toBe(1);
    expect(jpegOrientation(withExif(PLAIN, 6).subarray(0, 20))).toBe(1);
    expect(jpegOrientation(new Uint8Array())).toBe(1);
  });

  it('ignores values outside 1 to 8', () => {
    expect(jpegOrientation(withExif(PLAIN, 9))).toBe(1);
  });

  it('reads a JPEG that is part of a bigger buffer', () => {
    const big = new Uint8Array(100);
    const jpeg = withExif(PLAIN, 6);
    big.set(jpeg, 10);
    expect(jpegOrientation(big.subarray(10, 10 + jpeg.length))).toBe(6);
  });
});

describe('withoutOrientation', () => {
  it('returns an upright copy and leaves the original alone', () => {
    const turned = withExif(PLAIN, 6, true);
    const upright = withoutOrientation(turned);
    expect(jpegOrientation(upright)).toBe(1);
    expect(jpegOrientation(turned)).toBe(6);
    expect(upright.length).toBe(turned.length);
  });

  it('returns the same bytes when there is no orientation', () => {
    expect(withoutOrientation(PLAIN)).toBe(PLAIN);
  });
});
