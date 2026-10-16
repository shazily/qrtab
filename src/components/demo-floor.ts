import type { Any } from "@/components/floor";

/** Demo-only pass-through. Live simulated activity comes from the shared demo feed
 * (demo-orders.ts) via demoFloorExtras, so every screen shows the same tables,
 * statuses and totals. Kept as a stable import for the staff screens. */
export const isDemoId = (id?: string | null) => !!id && id.startsWith("demo-");

export function withDemoFloor(data: Any, demoMode: boolean): Any {
  if (!data || !demoMode) return data;
  return data;
}
