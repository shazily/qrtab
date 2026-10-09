import type { Any } from "@/components/floor";

/** Demo-only: fills idle tables with simulated, slowly-rotating service so every board looks busy.
 * Only call when the server's dual-gated demoMode is true. Simulated ids start with "demo-". */
const MENU = [
  ["Butter Chicken", 58], ["Butter Naan", 12], ["Mixed Grill Platter", 95], ["Fattoush Salad", 32],
  ["Chicken Biryani", 54], ["Hummus & Pita", 28], ["Lamb Rogan Josh", 68], ["Fresh Mint Lemonade", 22], ["Kunafa", 36],
] as const;
const WAITERS = ["Aisha", "Ravi", "Maria"];

export const isDemoId = (id?: string | null) => !!id && id.startsWith("demo-");

export function withDemoFloor<T extends Any>(data: T | undefined, demoMode: boolean): T | undefined {
  if (!data || !demoMode) return data;
  const tables = (data.tables ?? []) as Any[];
  const busy = new Set(((data.sessions ?? []) as Any[]).filter((s) => s.status === "active").map((s) => s.table_id));
  const phase = Math.floor(Date.now() / 30000);
  const sessions: Any[] = [];
  const orders: Any[] = [];
  tables.forEach((table, index) => {
    if (busy.has(table.id)) return;
    const stage = (index * 3 + phase) % 7; // 0 free, 1 ordering, 2-3 cooking, 4 ready, 5 served, 6 billed
    if (stage === 0) return;
    const sid = `demo-session-${table.id}-${phase - stage}`;
    const seated = Date.now() - (stage * 9 + 4) * 60000;
    sessions.push({ id: sid, table_id: table.id, status: "active", created_at: new Date(seated).toISOString(),
      party_size: index % 5 === 2 ? 9 : 2 + (index % 4), waiter_name: WAITERS[index % 3], demo_simulated: true });
    const status = stage >= 5 ? "served" : stage === 4 ? "ready" : stage === 3 ? "preparing" : "queued";
    const picks = [MENU[index % MENU.length]!, MENU[(index + 3) % MENU.length]!, MENU[(index + 7) % MENU.length]!];
    orders.push({ id: `${sid}-order`, table_session_id: sid, submitted_at: new Date(seated + 3 * 60000).toISOString(),
      approval_status: stage === 1 ? "pending" : "accepted", is_printed: stage === 6, demo_simulated: true,
      order_items: picks.map(([name, price], i) => ({ id: `${sid}-item-${i}`, item_name: name, unit_price: price,
        quantity: i === 0 ? 2 : 1, status, demo_simulated: true })) });
  });
  return { ...data, sessions: [...((data.sessions ?? []) as Any[]), ...sessions], orders: [...((data.orders ?? []) as Any[]), ...orders] } as T;
}
