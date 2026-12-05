import { localize, t } from '../../lib/i18n';
import { createBuilder } from './builder';
import { createCompressor } from './compressor';
import './style.css';

localize();
document.querySelector('nav')!.setAttribute('aria-label', t('toolsLabel'));
const section = (id: string) => document.getElementById(id)!;

const compressor = createCompressor(section('compress'));
const toCompress = (file: File) => {
  location.hash = '#compress';
  void compressor.load(file);
};
const tools = {
  photos: createBuilder(section('photos'), {
    text: { hint: 'photosHint', drop: 'photosDrop', choose: 'photosChoose' },
    accept: 'image/*',
    suffix: '',
    compress: toCompress,
  }),
  merge: createBuilder(section('merge'), {
    text: { hint: 'mergeHint', drop: 'mergeDrop', choose: 'mergeChoose' },
    accept: 'application/pdf,.pdf,image/*',
    suffix: '-merged',
    compress: toCompress,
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
