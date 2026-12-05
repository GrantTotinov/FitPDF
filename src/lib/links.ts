export const REPO_URL = 'https://github.com/GrantTotinov/FitPDF';
export const SPONSORS_URL = 'https://github.com/sponsors/GrantTotinov';
// Same pages as in AI Exporter, PlainSight, PixelSave and Popless.
export const COFFEE_URL = 'https://buymeacoffee.com/granttotinov';
export const AI_EXPORTER_URL = 'https://granttotinov.github.io/AIExporter/';
export const PLAINSIGHT_URL = 'https://github.com/GrantTotinov/PlainSight';
export const PIXELSAVE_URL = 'https://github.com/GrantTotinov/PixelSave';
export const POPLESS_URL = 'https://github.com/GrantTotinov/Popless';
// TODO(verify): AMO slug once the listing exists.
const AMO_SLUG = 'fitpdf';

export type TargetBrowser = 'chrome' | 'edge' | 'firefox';

/** The store page of the browser FitPDF runs in. */
export function storeUrl(target: TargetBrowser, extensionId: string): string {
  switch (target) {
    case 'firefox':
      return `https://addons.mozilla.org/firefox/addon/${AMO_SLUG}/`;
    case 'edge':
      return `https://microsoftedge.microsoft.com/addons/detail/${extensionId}`;
    default:
      return `https://chromewebstore.google.com/detail/${extensionId}`;
  }
}

export function reviewUrl(target: TargetBrowser, extensionId: string): string {
  const page = storeUrl(target, extensionId);
  switch (target) {
    case 'firefox':
      return `${page}reviews/`;
    case 'edge':
      return page; // Edge has no separate reviews page; ratings are on the main page
    default:
      return `${page}/reviews`;
  }
}

export interface ReportInfo {
  version: string;
  browser: string;
  language: string;
}

/**
 * Prefilled "A file does not work" issue. Only these three fields, never file names or contents:
 * the user reviews the form on GitHub and submits it themselves.
 */
export function reportUrl(info: ReportInfo): string {
  const url = new URL(`${REPO_URL}/issues/new`);
  url.searchParams.set('template', 'not-working.yml');
  for (const key of ['version', 'browser', 'language'] as const) {
    url.searchParams.set(key, info[key].slice(0, 40));
  }
  return url.href;
}

/** "Chrome 142" style name from the user agent, without anything identifying. */
export function browserName(target: TargetBrowser, userAgent: string): string {
  const pattern = { chrome: /Chrome\/(\d+)/, edge: /Edg\/(\d+)/, firefox: /Firefox\/(\d+)/ }[
    target
  ];
  const major = pattern.exec(userAgent)?.[1];
  const name = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' }[target];
  return major ? `${name} ${major}` : name;
}

// Ask right after the third file: the moment FitPDF has just helped.
const REVIEW_MIN_SAVED = 3;

export function shouldAskForReview(stats: { savedCount: number; reviewPromptDismissed: boolean }) {
  return !stats.reviewPromptDismissed && stats.savedCount >= REVIEW_MIN_SAVED;
}
