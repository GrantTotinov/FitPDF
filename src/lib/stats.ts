/** Local only (storage.local): never synced, never sent anywhere. */
export interface Stats {
  /** PDFs saved: made, merged, or compressed under the target. */
  savedCount: number;
  reviewPromptDismissed: boolean;
}

export async function loadStats(): Promise<Stats> {
  const s = await browser.storage.local.get(['savedCount', 'reviewPromptDismissed']);
  return {
    savedCount: typeof s.savedCount === 'number' ? s.savedCount : 0,
    reviewPromptDismissed: s.reviewPromptDismissed === true,
  };
}

/** Counts one more saved PDF and returns the new totals. */
export async function countSaved(): Promise<Stats> {
  const stats = await loadStats();
  stats.savedCount++;
  await browser.storage.local.set({ savedCount: stats.savedCount });
  return stats;
}
