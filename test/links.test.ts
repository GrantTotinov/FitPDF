import { describe, expect, it } from 'vitest';
import { browserName, reportUrl, reviewUrl, shouldAskForReview } from '../src/lib/links';

describe('reportUrl', () => {
  it('carries only version, browser and language, cut to 40 characters', () => {
    const url = new URL(
      reportUrl({ version: '1.2.3', browser: 'Chrome 142', language: 'x'.repeat(100) }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/GrantTotinov/FitPDF/issues/new');
    expect([...url.searchParams.keys()]).toEqual(['template', 'version', 'browser', 'language']);
    expect(url.searchParams.get('language')).toHaveLength(40);
  });
});

describe('browserName', () => {
  const edgeUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
  it.each([
    ['chrome', edgeUa, 'Chrome 142'],
    ['edge', edgeUa, 'Edge 142'],
    [
      'firefox',
      'Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0',
      'Firefox 145',
    ],
    ['firefox', 'nothing useful', 'Firefox'],
  ] as const)('%s', (target, ua, expected) => {
    expect(browserName(target, ua)).toBe(expected);
  });
});

describe('reviewUrl', () => {
  it('points at the store of the browser FitPDF runs in', () => {
    expect(reviewUrl('chrome', 'abc')).toBe('https://chromewebstore.google.com/detail/abc/reviews');
    expect(reviewUrl('edge', 'abc')).toBe('https://microsoftedge.microsoft.com/addons/detail/abc');
    expect(reviewUrl('firefox', 'x')).toBe(
      'https://addons.mozilla.org/firefox/addon/fitpdf/reviews/',
    );
  });
});

describe('shouldAskForReview', () => {
  it('asks from the third saved PDF on, until dismissed', () => {
    expect(shouldAskForReview({ savedCount: 2, reviewPromptDismissed: false })).toBe(false);
    expect(shouldAskForReview({ savedCount: 3, reviewPromptDismissed: false })).toBe(true);
    expect(shouldAskForReview({ savedCount: 50, reviewPromptDismissed: true })).toBe(false);
  });
});
