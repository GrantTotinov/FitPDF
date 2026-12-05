/** Paper sizes in PDF points (1/72 inch), portrait. */
export const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;
export type PageSize = keyof typeof PAGE_SIZES | 'image';

export const MARGINS = { none: 0, small: 24, large: 48 } as const;
export type Margin = keyof typeof MARGINS;

export interface Placement {
  /** Page size in points. */
  width: number;
  height: number;
  /** Where the image goes on the page, in points from the bottom left. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The page for a w x h pixel image. Paper turns to landscape for a wide image, and the image is
 * centered and scaled to fit inside the margin. 'image' makes the page the size of the image.
 */
export function placeImage(w: number, h: number, size: PageSize, margin: Margin): Placement {
  const m = MARGINS[margin];
  if (size === 'image') {
    // 96 pixels per inch, the size a browser shows the image at.
    const iw = w * 0.75;
    const ih = h * 0.75;
    return { width: iw + 2 * m, height: ih + 2 * m, x: m, y: m, w: iw, h: ih };
  }
  const [a, b] = PAGE_SIZES[size];
  const [width, height] = w > h ? [b, a] : [a, b];
  const s = Math.min((width - 2 * m) / w, (height - 2 * m) / h);
  return { width, height, x: (width - w * s) / 2, y: (height - h * s) / 2, w: w * s, h: h * s };
}
