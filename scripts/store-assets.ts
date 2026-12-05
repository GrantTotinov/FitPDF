// Renders the toolbar icons (public/icon/*.png) from store/icon.svg.
// Usage: pnpm store:assets
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const ICON = readFileSync('store/icon.svg', 'utf8');

async function icon(page: Page, path: string, size: number, art = size, pad = 0) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}</style><div style="width:${art}px;height:${art}px;margin:${pad}px">${ICON}</div>`,
  );
  await page.screenshot({ path, omitBackground: true });
  console.log(`${path}  ${size} x ${size}`);
}

mkdirSync('public/icon', { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  for (const size of [16, 32, 48, 128]) await icon(page, `public/icon/${size}.png`, size);
} finally {
  await browser.close();
}
