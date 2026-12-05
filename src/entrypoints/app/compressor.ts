import { compress, type Method } from '../../lib/compress';
import { download } from '../../lib/download';
import { t } from '../../lib/i18n';
import { closePdf, isPasswordError, openPdf, thumbnail } from '../../lib/pdfjs';
import { baseName, formatSize, isPdf, KB, MB, MIN_TARGET, PRESETS, sizeTag } from '../../lib/size';

const DEFAULT_TARGET = 200 * KB;
const PREVIEW_PX = 480;
const STEPS: Record<Exclude<Method, 'pages' | 'unchanged'>, 'stepLossless' | 'stepImages'> = {
  lossless: 'stepLossless',
  images: 'stepImages',
};

/** Compress PDF: one file, a target size, the gentlest result that fits. */
export function createCompressor(root: HTMLElement) {
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const input = $<HTMLInputElement>('input[type=file]');
  const info = $('.file-info');
  const custom = $('.custom');
  const customValue = $<HTMLInputElement>('.custom-value');
  const customUnit = $<HTMLSelectElement>('.custom-unit');
  const go = $<HTMLButtonElement>('.go');
  const status = $('.status');
  const resultBox = $('.result');

  for (const bytes of PRESETS) {
    const label = document.createElement('label');
    label.className = 'chip';
    const radio = Object.assign(document.createElement('input'), {
      type: 'radio',
      name: 'target',
      value: String(bytes),
      checked: bytes === DEFAULT_TARGET,
    });
    label.append(
      radio,
      Object.assign(document.createElement('span'), { textContent: formatSize(bytes) }),
    );
    $('.presets').append(label);
  }

  let file: { name: string; bytes: Uint8Array } | undefined;

  const target = (): number | undefined => {
    const choice = root.querySelector<HTMLInputElement>('input[name=target]:checked')!.value;
    const bytes =
      choice === 'other'
        ? Number(customValue.value) * (customUnit.value === 'MB' ? MB : KB)
        : Number(choice);
    return bytes >= MIN_TARGET ? Math.floor(bytes) : undefined;
  };

  root.addEventListener('change', (e) => {
    if (e.target === input) return;
    custom.hidden = root.querySelector<HTMLInputElement>('input[value=other]')?.checked !== true;
    if (!custom.hidden && e.target !== customValue && e.target !== customUnit) customValue.focus();
    resultBox.hidden = true; // a result for another target would mislead
  });

  const load = async (picked: File) => {
    resultBox.hidden = true;
    info.hidden = true;
    file = undefined;
    go.disabled = true;
    status.textContent = t('opening', picked.name);
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      const view = await openPdf(bytes);
      const pages = view.numPages;
      await closePdf(view);
      file = { name: picked.name, bytes };
      info.textContent = t('fileInfo', [picked.name, formatSize(bytes.length), String(pages)]);
      info.hidden = false;
      status.textContent = '';
      go.disabled = false;
    } catch (err) {
      console.warn('FitPDF:', picked.name, err);
      status.textContent = t(
        isPasswordError(err) ? 'skippedPassword' : 'skippedBroken',
        picked.name,
      );
    }
  };

  input.addEventListener('change', () => {
    const picked = input.files?.[0];
    input.value = '';
    if (picked) void load(picked);
  });

  go.addEventListener('click', async () => {
    const limit = target();
    if (!file) return;
    if (!limit) {
      status.textContent = t('targetInvalid');
      customValue.focus();
      return;
    }
    const { name, bytes } = file;
    go.disabled = true;
    resultBox.hidden = true;
    try {
      const result = await compress(bytes, limit, (method, page = 0, pages = 0) => {
        status.textContent =
          method === 'pages'
            ? t('stepPages', [String(page), String(pages)])
            : t(STEPS[method as keyof typeof STEPS]);
      });
      status.textContent = '';
      const fits = result.size <= limit;
      const unchanged = result.method === 'unchanged';
      $('.summary').textContent = unchanged
        ? t('doneUnchanged', formatSize(result.size))
        : fits
          ? t('doneFits', [formatSize(bytes.length), formatSize(result.size)])
          : t('doneTooBig', [formatSize(limit), formatSize(result.size)]);
      $('.warn').hidden = result.method !== 'pages';
      $('.result .actions').hidden = unchanged;
      $('.preview-box').hidden = unchanged;
      const outName = `${baseName(name)}-${sizeTag(fits ? limit : result.size)}.pdf`;
      $('.save').onclick = () => download(result.bytes, outName);
      if (!unchanged) {
        // Only a file that fits is saved right away; a too-big one waits for the button.
        if (fits) download(result.bytes, outName);
        const view = await openPdf(result.bytes);
        $('.preview').replaceChildren(await thumbnail(view, 1, PREVIEW_PX));
        await closePdf(view);
      }
      resultBox.hidden = false;
    } catch (err) {
      console.error('FitPDF:', err);
      status.textContent = t('failed', String((err as Error).message ?? err));
    } finally {
      go.disabled = false;
    }
  });

  return {
    load,
    add: async (files: File[]) => {
      const pdf = files.find(isPdf);
      if (pdf) await load(pdf);
    },
  };
}
