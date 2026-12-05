/**
 * The highest level (up to `max`) whose result fits in `limit` bytes, by binary search over
 * 1..max: tries `max` first, then about log2(max) more. If even level 1 is too big, returns the
 * smallest result it made. Copied from PixelSave, where the level is the JPEG quality.
 */
export async function fitSize<T extends { size: number }>(
  encode: (level: number) => Promise<T>,
  max: number,
  limit: number,
): Promise<T> {
  const first = await encode(max);
  if (first.size <= limit) return first;
  let best: T | undefined;
  let smallest = first;
  let lo = 1;
  let hi = max - 1;
  while (lo <= hi) {
    const level = (lo + hi) >> 1;
    const result = await encode(level);
    if (result.size <= limit) {
      best = result;
      lo = level + 1;
    } else {
      if (result.size < smallest.size) smallest = result;
      hi = level - 1;
    }
  }
  return best ?? smallest;
}
