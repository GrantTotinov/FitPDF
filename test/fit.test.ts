import { describe, expect, it } from 'vitest';
import { fitSize } from '../src/lib/fit';

/** Fake encoder: file size grows with quality, and every call is recorded. */
const fake = (bytesPerQuality: number) => {
  const calls: number[] = [];
  const encode = async (q: number) => {
    calls.push(q);
    return new Blob([new Uint8Array(q * bytesPerQuality)]);
  };
  return { calls, encode };
};

describe('fitSize', () => {
  it('keeps the chosen quality when the file already fits', async () => {
    const { calls, encode } = fake(10);
    expect((await fitSize(encode, 92, 1000)).size).toBe(920);
    expect(calls).toEqual([92]);
  });

  it('finds the highest quality that fits', async () => {
    const { calls, encode } = fake(1000);
    const blob = await fitSize(encode, 92, 50_500);
    expect(blob.size).toBe(50_000);
    expect(calls.length).toBeLessThanOrEqual(8);
  });

  it('fits exactly at the limit', async () => {
    const { encode } = fake(1000);
    expect((await fitSize(encode, 100, 37_000)).size).toBe(37_000);
  });

  it('returns the smallest file when nothing fits', async () => {
    const { calls, encode } = fake(1000);
    expect((await fitSize(encode, 92, 10)).size).toBe(1000);
    expect(calls).toContain(1);
  });

  it('works with quality 1 as the maximum', async () => {
    const { encode } = fake(1000);
    expect((await fitSize(encode, 1, 10)).size).toBe(1000);
  });
});
