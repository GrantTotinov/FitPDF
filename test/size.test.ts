import { describe, expect, it } from 'vitest';
import { baseName, formatSize, isPdf, sizeTag } from '../src/lib/size';

describe('formatSize', () => {
  it('rounds up, so a file never looks smaller than it is', () => {
    expect(formatSize(199_001, 'en')).toBe('200 KB');
    expect(formatSize(200_000, 'en')).toBe('200 KB');
    expect(formatSize(512, 'en')).toBe('1 KB');
    expect(formatSize(2_400_000, 'en')).toBe('2.4 MB');
    expect(formatSize(2_400_001, 'en')).toBe('2.5 MB');
    expect(formatSize(1_000_000, 'en')).toBe('1 MB');
  });

  it('uses the local decimal separator', () => {
    expect(formatSize(2_400_000, 'bg')).toBe('2,4 MB');
  });
});

describe('sizeTag', () => {
  it('names whole megabytes in MB and the rest in KB', () => {
    expect(sizeTag(200_000)).toBe('200KB');
    expect(sizeTag(1_000_000)).toBe('1MB');
    expect(sizeTag(1_500_000)).toBe('1500KB');
    expect(sizeTag(143_210)).toBe('143KB');
  });
});

describe('baseName', () => {
  it('drops the last extension only', () => {
    expect(baseName('report.final.pdf')).toBe('report.final');
    expect(baseName('IMG_0001.JPG')).toBe('IMG_0001');
    expect(baseName('.pdf')).toBe('.pdf');
    expect(baseName('')).toBe('document');
  });
});

describe('isPdf', () => {
  it('goes by type, or by name when the type is missing', () => {
    expect(isPdf(new File([], 'a', { type: 'application/pdf' }))).toBe(true);
    expect(isPdf(new File([], 'scan.PDF'))).toBe(true);
    expect(isPdf(new File([], 'photo.jpg', { type: 'image/jpeg' }))).toBe(false);
  });
});
