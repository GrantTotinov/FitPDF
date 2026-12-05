import { MARGINS, PAGE_SIZES, type Margin, type PageSize } from './layout';
import { MIN_TARGET, PRESETS } from './size';

/** The user's last choices, remembered in storage.sync. */
export interface Settings {
  pageSize: PageSize;
  margin: Margin;
  /** Compress target in bytes. */
  target: number;
}

export const SCHEMA_VERSION = 1;
export const SETTINGS_KEY = 'settings';
const DEFAULT_TARGET = PRESETS[2]!; // 200 KB

/** Where Letter paper is the norm. Everywhere else uses A4. */
const LETTER_REGIONS = new Set(['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE', 'PR', 'CR', 'GT']);

/** Letter for "en-US", "es-MX" or plain "en" (which means US English), A4 for the rest. */
export function defaultPageSize(locale: string): PageSize {
  try {
    const region = new Intl.Locale(locale).maximize().region;
    return region && LETTER_REGIONS.has(region) ? 'letter' : 'a4';
  } catch {
    return 'a4';
  }
}

/**
 * Turns whatever is in storage (nothing, an older schema, or garbage) into valid settings.
 * When the schema changes, bump SCHEMA_VERSION and convert old shapes here before the checks.
 */
export function migrate(raw: unknown, locale: string): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // hasOwn, not "in": "toString" in {} is true.
  const pageSize = s.pageSize === 'image' || Object.hasOwn(PAGE_SIZES, s.pageSize as string);
  const target = s.target;
  return {
    pageSize: pageSize ? (s.pageSize as PageSize) : defaultPageSize(locale),
    margin: Object.hasOwn(MARGINS, s.margin as string) ? (s.margin as Margin) : 'none',
    target:
      Number.isInteger(target) && (target as number) >= MIN_TARGET && (target as number) < 1e12
        ? (target as number)
        : DEFAULT_TARGET,
  };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.sync.get(SETTINGS_KEY);
  return migrate(stored[SETTINGS_KEY], navigator.language);
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...(await loadSettings()), ...patch };
  await browser.storage.sync.set({ [SETTINGS_KEY]: { schemaVersion: SCHEMA_VERSION, ...next } });
}
