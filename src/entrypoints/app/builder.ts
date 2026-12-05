import { PDFDocument } from '@cantoo/pdf-lib';
import { buildPdf, type Part } from '../../lib/build';
import { download } from '../../lib/download';
import { fileSize, localize, t, type MessageKey } from '../../lib/i18n';
import { prepareImage } from '../../lib/images';
import type { Margin, PageSize } from '../../lib/layout';
import { closePdf, isPasswordError, openPdf, thumbnail } from '../../lib/pdfjs';
import type { Settings } from '../../lib/settings';
import { baseName, isPdf } from '../../lib/size';

export interface BuilderOptions {
  text: Record<'hint' | 'drop' | 'choose', MessageKey>;
  /** File picker filter. Dropped files can be photos or PDFs in both tools. */
  accept: string;
  /** Added to the first file's name for the result. */
  suffix: string;
  /** Opens the result in the compress tool. */
  compress: (file: File) => void;
  /** Page size and margin to start with, and where changes go. */
  settings: Settings;
  remember: (patch: Partial<Settings>) => void;
  /** Called after each PDF saved. */
  saved: () => void;
}

/** A page of the result: a page of a PDF or a photo, with its card in the list. */
type Item = Part & { el: HTMLLIElement; file: string };

const THUMB_PX = 140;
const ACTIONS = [
  ['rotate', 'rotate', '↻'],
  ['earlier', 'moveEarlier', '←'],
  ['later', 'moveLater', '→'],
  ['remove', 'remove', '✕'],
] as const;

/** Photos to PDF and Merge PDF: add files, arrange the pages, save one PDF. */
export function createBuilder(root: HTMLElement, options: BuilderOptions) {
  root.append(document.querySelector<HTMLTemplateElement>('#builder')!.content.cloneNode(true));
  localize(root);
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  for (const [key, message] of Object.entries(options.text)) {
    $(`[data-key="${key}"]`).textContent = t(message);
  }
  // Both tools are on one page: their radio groups need their own names.
  for (const radio of root.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
    const setting = radio.name as 'pageSize' | 'margin';
    radio.checked = radio.value === options.settings[setting];
    radio.name = `${root.id}-${setting}`;
    radio.addEventListener('change', () => options.remember({ [setting]: radio.value }));
  }
  const input = $<HTMLInputElement>('input[type=file]');
  input.accept = options.accept;
  const list = $<HTMLOListElement>('.pages');
  const make = $<HTMLButtonElement>('.make');
  const clear = $<HTMLButtonElement>('.clear');
  const status = $('.status');
  const skipped = $<HTMLUListElement>('.skipped');
  const done = $('.done');

  let items: Item[] = [];
  let result: { bytes: Uint8Array; name: string } | undefined;
  let busy = false;

  const render = () => {
    list.replaceChildren(...items.map((item) => item.el));
    make.disabled = busy || items.length === 0;
    clear.hidden = items.length === 0;
    $('.order-hint').hidden = items.length < 2;
    $('.options').hidden = !items.some((item) => item.kind === 'image');
  };
  /** Any change to the pages makes the last result out of date. */
  const changed = () => {
    result = undefined;
    done.hidden = true;
    status.textContent = '';
    render();
  };

  const card = (thumb: HTMLElement, label: string) => {
    const li = document.createElement('li');
    li.className = 'page';
    li.draggable = true;
    const box = document.createElement('div');
    box.className = 'thumb';
    box.append(thumb);
    const caption = document.createElement('span');
    caption.className = 'caption';
    caption.textContent = caption.title = label;
    const tools = document.createElement('div');
    tools.className = 'page-tools';
    for (const [action, key, glyph] of ACTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.action = action;
      button.textContent = glyph;
      button.title = t(key);
      button.setAttribute('aria-label', `${t(key)}: ${label}`);
      tools.append(button);
    }
    li.append(box, caption, tools);
    return li;
  };

  const addImage = async (file: File) => {
    const img = new Image();
    img.alt = '';
    img.draggable = false; // the card is dragged, not the picture
    img.src = URL.createObjectURL(file);
    await img.decode(); // fails for files the browser cannot show (HEIC in Chrome, not an image)
    const image = await prepareImage(file);
    items.push({ kind: 'image', image, turn: 0, file: file.name, el: card(img, file.name) });
  };

  const addPdf = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = await openPdf(bytes); // fails first for a password, with a clear error
    // password '': opens PDFs that are locked against editing but not against reading.
    const pdf = await PDFDocument.load(bytes, { password: '', updateMetadata: false });
    const thumbs = pdf.getPages().map((_, index) => {
      const placeholder = document.createElement('canvas');
      const label = t('pageLabel', [file.name, String(index + 1)]);
      items.push({
        kind: 'page',
        pdf,
        index,
        turn: 0,
        file: file.name,
        el: card(placeholder, label),
      });
      return placeholder;
    });
    // Pictures come after the cards: a long PDF can be arranged before every page is drawn.
    void (async () => {
      for (const [index, placeholder] of thumbs.entries()) {
        try {
          placeholder.replaceWith(await thumbnail(view, index + 1, THUMB_PX));
        } catch {
          // A page PDF.js cannot draw keeps its blank card and is still copied.
        }
      }
      await closePdf(view);
    })();
  };

  const add = async (files: File[]) => {
    const problems: string[] = [];
    for (const file of files) {
      status.textContent = t('opening', file.name);
      try {
        await (isPdf(file) ? addPdf(file) : addImage(file));
      } catch (err) {
        console.warn('FitPDF:', file.name, err);
        problems.push(t(isPasswordError(err) ? 'skippedPassword' : 'skippedBroken', file.name));
      }
      changed();
    }
    skipped.replaceChildren(
      ...problems.map((text) => Object.assign(document.createElement('li'), { textContent: text })),
    );
    skipped.hidden = problems.length === 0;
  };

  input.addEventListener('change', () => {
    void add([...(input.files ?? [])]);
    input.value = ''; // the same file can be chosen again
  });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item!);
  };

  list.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>('button[data-action]');
    const n = items.findIndex((item) => button && item.el.contains(button));
    const item = items[n];
    if (!button || !item) return;
    switch (button.dataset.action) {
      case 'rotate':
        item.turn = (item.turn + 90) % 360;
        item.el.style.setProperty('--turn', `${item.turn}deg`);
        break;
      case 'earlier':
        move(n, n - 1);
        break;
      case 'later':
        move(n, n + 1);
        break;
      case 'remove':
        items.splice(n, 1);
        break;
    }
    changed();
    if (button.isConnected) button.focus(); // moving the card takes the focus away
  });

  // Drag a card onto another one: it goes before or after it, by which half it is dropped on.
  let dragged: Item | undefined;
  list.addEventListener('dragstart', (e) => {
    dragged = items.find((item) => item.el === (e.target as Element).closest('li'));
    e.dataTransfer?.setData('text/plain', ''); // Firefox only starts a drag that carries data
    dragged?.el.classList.add('dragging');
  });
  list.addEventListener('dragover', (e) => {
    if (dragged) e.preventDefault();
  });
  list.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault();
    const li = (e.target as Element).closest('li');
    const target = items.find((item) => item.el === li);
    if (li && target && target !== dragged) {
      const box = li.getBoundingClientRect();
      const after = e.clientX > box.left + box.width / 2;
      items.splice(items.indexOf(dragged), 1);
      items.splice(items.indexOf(target) + (after ? 1 : 0), 0, dragged);
      changed();
    }
  });
  list.addEventListener('dragend', () => {
    dragged?.el.classList.remove('dragging');
    dragged = undefined;
  });

  const checked = (name: string) =>
    root.querySelector<HTMLInputElement>(`input[name="${root.id}-${name}"]:checked`)!.value;

  make.addEventListener('click', async () => {
    busy = true;
    render();
    status.textContent = t('making');
    try {
      const bytes = await buildPdf(
        items,
        checked('pageSize') as PageSize,
        checked('margin') as Margin,
      );
      const name = `${baseName(items[0]!.file)}${options.suffix}.pdf`;
      result = { bytes, name };
      download(bytes, name);
      status.textContent = t('saved', [name, fileSize(bytes.length)]);
      done.hidden = false;
      options.saved();
    } catch (err) {
      console.error('FitPDF:', err);
      status.textContent = t('failed', String((err as Error).message ?? err));
    } finally {
      busy = false;
      render();
    }
  });
  $('.again').addEventListener('click', () => result && download(result.bytes, result.name));
  $('.shrink').addEventListener('click', () => {
    if (result) {
      options.compress(
        new File([result.bytes as Uint8Array<ArrayBuffer>], result.name, {
          type: 'application/pdf',
        }),
      );
    }
  });
  clear.addEventListener('click', () => {
    items = [];
    skipped.hidden = true;
    changed();
  });

  return { add };
}
