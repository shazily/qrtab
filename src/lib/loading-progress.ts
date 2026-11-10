/** Setup steps, not a fabricated estimate of download bytes or time remaining. */
export function loadingProgress(completed: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((Math.max(0, Math.min(completed, total)) / total) * 100);
}