import { z } from "zod";

export const GOOGLE_SYNC_INTERVAL = 24 * 60 * 60 * 1000;
export const GOOGLE_SYNC_BATCH = 5;
export const googleSyncSchema = z.object({
  enabled: z.boolean().default(false),
  lastAttempt: z.string().datetime().nullable().default(null),
  error: z.string().nullable().default(null),
});
export type GoogleSyncState = z.infer<typeof googleSyncSchema>;
export function googleSyncState(payload: unknown): GoogleSyncState {
  const result = googleSyncSchema.safeParse(payload);
  return result.success ? result.data : { enabled: false, lastAttempt: null, error: null };
}
export function googleSyncDue(lastAttempt: string | null, now = Date.now()) {
  return !lastAttempt || !Number.isFinite(Date.parse(lastAttempt)) || now - Date.parse(lastAttempt) >= GOOGLE_SYNC_INTERVAL;
}
export function googleSyncKey(placeId: string) { return `google-sync:${placeId}`; }
