import { describe, expect, it } from 'vitest';
import { placeImage } from '../src/lib/layout';

describe('placeImage', () => {
  it('fills a portrait A4 page with a tall photo, centered', () => {
    const p = placeImage(3000, 4000, 'a4', 'none');
    expect([p.width, p.height]).toEqual([595.28, 841.89]);
    expect(p.w).toBeCloseTo(595.28);
    expect(p.h).toBeCloseTo((4000 * 595.28) / 3000);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo((841.89 - p.h) / 2);
  });

  it('turns the paper for a wide photo', () => {
    const p = placeImage(4000, 3000, 'letter', 'none');
    expect([p.width, p.height]).toEqual([792, 612]);
  });

  it('keeps the margin on the tight side', () => {
    const p = placeImage(1000, 1000, 'a4', 'large');
    expect(p.x).toBeCloseTo(48);
    expect(p.w).toBeCloseTo(595.28 - 96);
    expect(p.h).toBeCloseTo(p.w);
  });

  it('scales small photos up to the page', () => {
    expect(placeImage(30, 40, 'a4', 'none').w).toBeCloseTo(595.28);
  });

  it('makes the page the size of the photo at 96 dpi, plus the margin', () => {
    expect(placeImage(800, 600, 'image', 'small')).toEqual({
      width: 648,
      height: 498,
      x: 24,
      y: 24,
      w: 600,
      h: 450,
    });
  });
});
