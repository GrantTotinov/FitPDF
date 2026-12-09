import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Messages = Record<string, { message: string; placeholders?: Record<string, unknown> }>;
const dir = 'public/_locales';
const load = (locale: string): Messages =>
  JSON.parse(readFileSync(`${dir}/${locale}/messages.json`, 'utf8'));
const en = load('en');
const locales = readdirSync(dir);
const PRIORITY = 'en bg hi es pt_BR id de fr it ja ko nl pl ru tr uk vi zh_CN zh_TW'.split(' ');

describe('locales', () => {
  it('covers the priority locales', () => {
    for (const l of PRIORITY) expect(locales).toContain(l);
  });

  describe.each(locales)('%s', (locale) => {
    const m = load(locale);

    it('respects store limits and keeps the brand', () => {
      expect(m.extName?.message.length ?? 0).toBeLessThanOrEqual(75);
      expect(m.extDescription?.message.length ?? 0).toBeLessThanOrEqual(132);
      expect(m.extName?.message).toContain('FitPDF');
    });

    it('has every English key, and no others', () => {
      expect(Object.keys(m).sort()).toEqual(Object.keys(en).sort());
    });

    it('keeps placeholders', () => {
      for (const [key, value] of Object.entries(m)) {
        for (const p of Object.keys(en[key]?.placeholders ?? {})) {
          expect(value.message, key).toContain('$' + p.toUpperCase() + '$');
        }
      }
    });

    it('has no em dashes in user-facing text', () => {
      for (const { message } of Object.values(m)) expect(message).not.toContain('—');
    });
  });
});
