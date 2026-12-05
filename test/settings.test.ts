import { describe, expect, it } from 'vitest';
import { defaultPageSize, migrate } from '../src/lib/settings';

describe('defaultPageSize', () => {
  it.each([
    ['en-US', 'letter'],
    ['en', 'letter'], // plain English means US English
    ['es-MX', 'letter'],
    ['fr-CA', 'letter'],
    ['en-GB', 'a4'],
    ['es', 'a4'],
    ['hi-IN', 'a4'],
    ['bg', 'a4'],
    ['pt-BR', 'a4'],
    ['not a locale!', 'a4'],
  ])('%s -> %s', (locale, size) => {
    expect(defaultPageSize(locale)).toBe(size);
  });
});

describe('migrate', () => {
  it('fills in defaults for nothing or garbage', () => {
    for (const raw of [undefined, null, 'x', 42, []]) {
      expect(migrate(raw, 'bg')).toEqual({ pageSize: 'a4', margin: 'none', target: 200_000 });
    }
  });

  it('keeps valid values', () => {
    const s = { schemaVersion: 1, pageSize: 'image', margin: 'large', target: 1_500_000 };
    expect(migrate(s, 'en-US')).toEqual({ pageSize: 'image', margin: 'large', target: 1_500_000 });
  });

  it('replaces invalid values one by one', () => {
    expect(migrate({ pageSize: 'a3', margin: 'toString', target: 5_000 }, 'en-US')).toEqual({
      pageSize: 'letter',
      margin: 'none',
      target: 200_000,
    });
    expect(migrate({ target: 123.5 }, 'bg').target).toBe(200_000);
  });
});
