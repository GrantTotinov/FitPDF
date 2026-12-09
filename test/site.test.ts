import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';

const BASE = 'https://granttotinov.github.io/FitPDF/';
/** Copied from store/ when the site is published (.github/workflows/pages.yml). */
const DEPLOYED = ['site/icon.svg', 'site/og.png'];
const pages = readdirSync('site', { recursive: true, encoding: 'utf8' })
  .map((f) => f.split(/[\\/]/).join('/'))
  .filter((f) => f.endsWith('.html'));
const sitemap = readFileSync('site/sitemap.xml', 'utf8');

describe.each(pages)('site/%s', (page) => {
  const html = readFileSync(`site/${page}`, 'utf8');
  const address = BASE + page.replace(/index\.html$/, '');

  it('has a language, a title, a description and its canonical address', () => {
    expect(html).toMatch(/<html lang="[a-z]{2}">/);
    const title = /<title>([^<]+)<\/title>/.exec(html)?.[1] ?? '';
    expect(title).toContain('FitPDF');
    expect(title.length).toBeLessThanOrEqual(70);
    const description = /name="description"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(/rel="canonical" href="([^"]+)"/.exec(html)?.[1]).toBe(address);
  });

  it('is in the sitemap', () => {
    expect(sitemap).toContain(`<loc>${address}</loc>`);
  });

  it('has one heading and a way to install', () => {
    expect(html.split('<h1').length - 1).toBe(1);
    expect(html).toContain('#install');
  });

  it('has no em dashes', () => {
    expect(html).not.toContain('—');
  });

  it('links only to files that exist', () => {
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const path = link!.split('#')[0]!;
      if (!path || /^(https?|mailto):/.test(path)) continue;
      const file = posix.join(
        'site',
        posix.dirname(page),
        path.endsWith('/') ? `${path}index.html` : path,
      );
      if (DEPLOYED.includes(file)) continue;
      expect(existsSync(file), `${link} from ${page}`).toBe(true);
    }
  });
});
