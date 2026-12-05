import { compress, type Method } from '../../lib/compress';
import { download } from '../../lib/download';
import { fileSize, t } from '../../lib/i18n';
import { closePdf, isPasswordError, openPdf, thumbnail } from '../../lib/pdfjs';
import { baseName, isPdf, KB, MB, MIN_TARGET, PRESETS, sizeTag } from '../../lib/size';

const PREVIEW_PX = 480;
const STEPS: Record<Exclude<Method, 'pages' | 'unchanged'>, 'stepLossless' | 'stepImages'> = {
  lossless: 'stepLossless',
  images: 'stepImages',
};

export interface CompressorOptions {
  /** Target to start with, in bytes, and where a new choice goes. */
  target: number;
  remember: (target: number) => void;
  /** Called after each file saved under the target. */
  saved: () => void;
}

/** Compress PDF: one file, a target size, the gentlest result that fits. */
export function createCompressor(root: HTMLElement, options: CompressorOptions) {
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const input = $<HTMLInputElement>('input[type=file]');
  const info = $('.file-info');
  const custom = $('.custom');
  const customValue = $<HTMLInputElement>('.custom-value');
  const customUnit = $<HTMLSelectElement>('.custom-unit');
  const go = $<HTMLButtonElement>('.go');
  const stop = $<HTMLButtonElement>('.stop');
  const status = $('.status');
  const resultBox = $('.result');

  for (const bytes of PRESETS) {
    const label = document.createElement('label');
    label.className = 'chip';
    const radio = Object.assign(document.createElement('input'), {
      type: 'radio',
      name: 'target',
      value: String(bytes),
      checked: bytes === options.target,
    });
    label.append(
      radio,
      Object.assign(document.createElement('span'), { textContent: fileSize(bytes) }),
    );
    $('.presets').append(label);
  }
  const other = $<HTMLInputElement>('input[value=other]');
  if (!PRESETS.includes(options.target)) {
    other.checked = true;
    const mb = options.target % MB === 0;
    customUnit.value = mb ? 'MB' : 'KB';
    customValue.value = String(options.target / (mb ? MB : KB));
  }
  custom.hidden = !other.checked;

  let file: { name: string; bytes: Uint8Array } | undefined;
  let running: AbortController | undefined;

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
    custom.hidden = !other.checked;
    if (other.checked && e.target === other) customValue.focus();
    resultBox.hidden = true; // a result for another target would mislead
    const limit = target();
    if (limit) options.remember(limit);
  });

  const load = async (picked: File) => {
    running?.abort();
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
      info.textContent = t('fileInfo', [picked.name, fileSize(bytes.length), String(pages)]);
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

  stop.addEventListener('click', () => running?.abort());

  go.addEventListener('click', async () => {
    const limit = target();
    if (!file) return;
    if (!limit) {
      status.textContent = t('targetInvalid');
      customValue.focus();
      return;
    }
    const { name, bytes } = file;
    const controller = (running = new AbortController());
    go.disabled = true;
    stop.hidden = false;
    resultBox.hidden = true;
    try {
      const result = await compress(
        bytes,
        limit,
        (method, page = 0, pages = 0) => {
          status.textContent =
            method === 'pages'
              ? t('stepPages', [String(page), String(pages)])
              : t(STEPS[method as keyof typeof STEPS]);
        },
        controller.signal,
      );
      controller.signal.throwIfAborted(); // stopped during the last step
      status.textContent = '';
      const fits = result.size <= limit;
      const unchanged = result.method === 'unchanged';
      $('.summary').textContent = unchanged
        ? t('doneUnchanged', fileSize(result.size))
        : fits
          ? t('doneFits', [fileSize(bytes.length), fileSize(result.size)])
          : t('doneTooBig', [fileSize(limit), fileSize(result.size)]);
      $('.warn').hidden = result.method !== 'pages';
      $('.result .actions').hidden = unchanged;
      $('.preview-box').hidden = unchanged;
      const outName = `${baseName(name)}-${sizeTag(fits ? limit : result.size)}.pdf`;
      $('.save').onclick = () => download(result.bytes, outName);
      if (!unchanged) {
        // Only a file that fits is saved right away; a too-big one waits for the button.
        if (fits) {
          download(result.bytes, outName);
          options.saved();
        }
        const view = await openPdf(result.bytes);
        $('.preview').replaceChildren(await thumbnail(view, 1, PREVIEW_PX));
        await closePdf(view);
      }
      resultBox.hidden = false;
    } catch (err) {
      if (controller.signal.aborted) {
        status.textContent = t('stopped');
      } else {
        console.error('FitPDF:', err);
        status.textContent = t('failed', String((err as Error).message ?? err));
      }
    } finally {
      if (running === controller) running = undefined;
      stop.hidden = true;
      go.disabled = !file;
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
