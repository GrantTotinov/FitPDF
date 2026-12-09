import { localize, t } from '../../lib/i18n';
import {
  AI_EXPORTER_URL,
  browserName,
  COFFEE_URL,
  PIXELSAVE_URL,
  PLAINSIGHT_URL,
  POPLESS_URL,
  REPO_URL,
  reportUrl,
  reviewUrl,
  shouldAskForReview,
  SPONSORS_URL,
  type TargetBrowser,
} from '../../lib/links';
import { loadSettings, saveSettings } from '../../lib/settings';
import { countSaved, loadStats } from '../../lib/stats';
import { createBuilder } from './builder';
import { createCompressor } from './compressor';
import './style.css';

document.documentElement.lang = browser.i18n.getUILanguage();
localize();
document.querySelector('nav')!.setAttribute('aria-label', t('toolsLabel'));
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const target = import.meta.env.BROWSER as TargetBrowser;

// Review prompt: after the third saved PDF, shown in the page only, until dismissed or used.
const review = byId('review');
const dismissReview = () => {
  review.hidden = true;
  void browser.storage.local.set({ reviewPromptDismissed: true });
};
byId<HTMLAnchorElement>('review-link').href = reviewUrl(target, browser.runtime.id);
byId('review-link').addEventListener('click', dismissReview);
byId('review-dismiss').addEventListener('click', dismissReview);
const showReview = (stats: Awaited<ReturnType<typeof loadStats>>) => {
  if (shouldAskForReview(stats)) review.hidden = false;
};
const saved = async () => showReview(await countSaved());

const [settings, stats] = await Promise.all([loadSettings(), loadStats()]);
showReview(stats);

const section = (id: string) => byId(id);
const compressor = createCompressor(section('compress'), {
  target: settings.target,
  remember: (target) => void saveSettings({ target }),
  saved,
});
const toCompress = (file: File) => {
  location.hash = '#compress';
  void compressor.load(file);
};
const builderShared = {
  settings,
  remember: (patch: Parameters<typeof saveSettings>[0]) => void saveSettings(patch),
  saved,
  compress: toCompress,
};
const tools = {
  photos: createBuilder(section('photos'), {
    ...builderShared,
    text: { hint: 'photosHint', drop: 'photosDrop', choose: 'photosChoose' },
    accept: 'image/*',
    suffix: '',
  }),
  merge: createBuilder(section('merge'), {
    ...builderShared,
    text: { hint: 'mergeHint', drop: 'mergeDrop', choose: 'mergeChoose' },
    accept: 'application/pdf,.pdf,image/*',
    suffix: '-merged',
  }),
  compress: compressor,
};
type Tool = keyof typeof tools;

const current = (): Tool => {
  const id = location.hash.slice(1);
  return id in tools ? (id as Tool) : 'photos';
};
const show = () => {
  for (const id of Object.keys(tools)) section(id).hidden = id !== current();
  for (const a of document.querySelectorAll('nav a')) {
    if (a.getAttribute('href') === `#${current()}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
};
addEventListener('hashchange', show);
show();

// Files dropped anywhere go to the open tool, and the browser never opens them instead.
addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
});
addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files ?? [])];
  if (files.length === 0) return;
  e.preventDefault();
  void tools[current()].add(files);
});

const version = browser.runtime.getManifest().version;
byId('version').textContent = t('version', version);
const links: Record<string, string> = {
  coffee: COFFEE_URL,
  sponsor: SPONSORS_URL,
  star: REPO_URL,
  source: REPO_URL,
  'ai-exporter': AI_EXPORTER_URL,
  plainsight: PLAINSIGHT_URL,
  pixelsave: PIXELSAVE_URL,
  popless: POPLESS_URL,
  report: reportUrl({
    version,
    browser: browserName(target, navigator.userAgent),
    language: browser.i18n.getUILanguage(),
  }),
};
for (const [id, href] of Object.entries(links)) byId<HTMLAnchorElement>(id).href = href;
