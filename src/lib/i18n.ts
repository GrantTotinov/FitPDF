import { formatSize } from './size';

export type MessageKey = Parameters<typeof browser.i18n.getMessage>[0];

export const t = (key: MessageKey, subs?: string | string[]) => browser.i18n.getMessage(key, subs);

/** Fills every [data-i18n] element with its message: Chrome does not translate extension HTML. */
export function localize(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as MessageKey);
  }
  for (const el of root.querySelectorAll<HTMLInputElement>('[data-placeholder]')) {
    el.placeholder = t(el.dataset.placeholder as MessageKey);
  }
}

/** "187 KB", "2.4 MB" with the decimal separator of the UI language. */
export const fileSize = (bytes: number) => formatSize(bytes, browser.i18n.getUILanguage());
