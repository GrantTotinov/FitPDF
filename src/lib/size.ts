/**
 * KB and MB are decimal (1 KB = 1000 bytes). Sites that count 1 KB as 1024 bytes allow a little
 * more, so a file under the target passes either way.
 */
export const KB = 1000;
export const MB = 1000 * KB;

/** The sizes upload forms ask for most. */
export const PRESETS = [50 * KB, 100 * KB, 200 * KB, 300 * KB, 500 * KB, MB, 2 * MB];

/** Smallest target: below this even one page of text does not fit. */
export const MIN_TARGET = 10 * KB;

/** "187 KB", "2.4 MB". Rounds up, so a file is never shown smaller than it is. */
export function formatSize(bytes: number, locale?: string): string {
  const mb = bytes >= MB;
  const value = mb ? Math.ceil(bytes / (MB / 10)) / 10 : Math.ceil(bytes / KB);
  return `${value.toLocaleString(locale)} ${mb ? 'MB' : 'KB'}`;
}

/** "200KB", "1MB": for file names. */
export function sizeTag(bytes: number): string {
  return bytes >= MB && bytes % MB === 0 ? `${bytes / MB}MB` : `${Math.floor(bytes / KB)}KB`;
}

/** "report.final.pdf" -> "report.final" */
export function baseName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return (dot > 0 ? fileName.slice(0, dot) : fileName) || 'document';
}

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
