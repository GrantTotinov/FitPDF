import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'store/listing';
const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
/** The text after "**Title** (75 max): " style labels. */
const field = (text: string, name: string) =>
  text
    .split(/\r?\n/)
    .find((line) => line.startsWith(`**${name}**`))
    ?.split('): ')
    .slice(1)
    .join('): ');

describe('store listings', () => {
  it('exist for every UI locale', () => {
    const locales = readdirSync('public/_locales');
    expect(files.map((f) => f.replace('.md', '')).sort()).toEqual(locales.sort());
  });

  describe.each(files)('%s', (file) => {
    const text = readFileSync(`${dir}/${file}`, 'utf8');
    const listing = text.slice(text.indexOf('**Title**'));
    const messages = JSON.parse(
      readFileSync(`public/_locales/${file.replace('.md', '')}/messages.json`, 'utf8'),
    );

    it('uses the extension name and description as title and short description', () => {
      expect(field(text, 'Title')).toBe(messages.extName.message);
      expect(field(text, 'Short description')).toBe(messages.extDescription.message);
    });

    // Chrome Web Store spam policy: no key phrase more than 5 times.
    it.each(['FitPDF', 'JPG', 'KB'])('uses %s at most 5 times', (word) => {
      expect(listing.split(word).length - 1).toBeLessThanOrEqual(5);
    });

    it('has no em dashes', () => {
      expect(text).not.toContain('—');
    });
  });
});
