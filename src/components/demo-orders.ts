import { useEffect, useState } from "react";
import type { Any } from "@/components/floor";

type DemoTicket = { tableNumber: string; partySize: number; order: Any; step: number };
type Snapshot = { updatedAt: number; sequence: number; tickets: DemoTicket[] };
const DISHES = [
  ["Butter Chicken", "Butter Naan", "Fresh Mint Lemonade"],
  ["Mixed Grill Platter", "Fattoush Salad", "Arabic Bread Basket"],
  ["Chicken Biryani", "Cucumber Raita", "Sweet Lassi"],
  ["Lamb Rogan Josh", "Saffron Pulao", "Garlic Cheese Naan"],
  ["Charcoal Chicken Tikka", "Hummus & Pita", "Kunafa"],
];

function ticket(sequence: number, step = 0): DemoTicket {
  const id = `demo-live-${Date.now()}-${String(sequence).padStart(6, "0")}`;
  const status = step >= 4 ? "ready" : step >= 2 ? "preparing" : "queued";
  return {
    tableNumber: String((sequence * 5) % 12 + 1), partySize: sequence % 4 === 1 ? 8 : 2 + (sequence % 4), step,
    order: {
      id, submitted_at: new Date(Date.now() - step * 60000).toISOString(),
      approval_status: step === 0 ? "pending" : "accepted", demo_simulated: true,
      is_printed: sequence % 3 === 0,
      order_items: (DISHES[sequence % DISHES.length] ?? DISHES[0] ?? []).map((name, index) => ({
        id: `${id}-${index}`, item_name: name, quantity: index === 0 ? 2 : 1,
        status, demo_simulated: true,
      })),
    },
  };
}

/** Storage key for the shared feed, so other hooks can subscribe to the same updates. */
export const demoOrdersKey = (restaurantId: string, branchId: string) =>
  `tableqr-demo-orders-v1:${restaurantId}:${branchId}`;

/** One browser-local feed shared by standalone boards and manager iframes. */
export function useDemoOrders(enabled: boolean, restaurantId: string, branchId: string) {
  const [tickets, setTickets] = useState<DemoTicket[]>([]);
  const key = demoOrdersKey(restaurantId, branchId);
  useEffect(() => {
    if (!enabled) { setTickets([]); return; }
    let fallback: Snapshot = { updatedAt: Date.now(), sequence: 5, tickets: [ticket(1), ticket(2, 1), ticket(3, 2), ticket(4, 4)] };
    function read(): Snapshot {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const value = JSON.parse(raw) as Snapshot;
          if (Array.isArray(value.tickets) && Date.now() - value.updatedAt < 60000) return value;
        }
      } catch { /* Storage may be disabled; the local feed still works. */ }
      return fallback;
    }
    function write(value: Snapshot) {
      fallback = value;
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Local-only fallback. */ }
      setTickets(value.tickets);
      window.dispatchEvent(new Event(key));
    }
    const sync = () => setTickets(read().tickets);
    write(read());
    const interval = window.setInterval(() => {
      const current = read();
      if (Date.now() - current.updatedAt < 7000) return;
      const progressed = current.tickets.map((entry) => {
        const step = entry.step + 1;
        const status = step >= 6 ? "served" : step >= 4 ? "ready" : step >= 2 ? "preparing" : "queued";
        return { ...entry, step, order: { ...entry.order,
          approval_status: entry.order.approval_status === "pending" ? "accepted" : entry.order.approval_status,
          order_items: entry.order.order_items.map((item: Any) => ({ ...item, status: entry.order.approval_status === "cancelled" ? item.status : status })),
        } };
      }).filter((entry) => entry.step < 8);
      write({ updatedAt: Date.now(), sequence: current.sequence + 1, tickets: [ticket(current.sequence), ...progressed].slice(0, 9) });
    }, 1000);
    window.addEventListener("storage", sync);
    window.addEventListener(key, sync);
    return () => { window.clearInterval(interval); window.removeEventListener("storage", sync); window.removeEventListener(key, sync); };
  }, [enabled, key]);

  function change(orderId: string, status: "queued" | "preparing" | "ready" | "served" | "cancelled", itemId?: string) {
    if (!enabled) return;
    let current: Snapshot;
    try {
      const raw = localStorage.getItem(key);
      current = raw ? JSON.parse(raw) as Snapshot : { updatedAt: Date.now(), sequence: 10, tickets };
    } catch { current = { updatedAt: Date.now(), sequence: 10, tickets }; }
    const next = { ...current, tickets: current.tickets.map((entry) => entry.order.id !== orderId ? entry : {
      ...entry, step: status === "served" ? 6 : status === "ready" ? 4 : status === "preparing" ? 2 : 1,
      order: { ...entry.order, approval_status: status === "cancelled" ? "cancelled" : "accepted",
        order_items: entry.order.order_items.map((item: Any) => !itemId || item.id === itemId ? { ...item, status: status === "cancelled" ? item.status : status } : item),
      },
    }) };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Local-only fallback. */ }
    setTickets(next.tickets);
    window.dispatchEvent(new Event(key));
  }
  return { tickets, change };
}

/** Stable per-order demo ids so change-tracking animations work on the shared feed. */
export function demoTicketIds(tickets: DemoTicket[]) {
  return tickets.map((entry) => entry.order.id);
}

/** Turns live-feed tickets into sessions + orders so table views show the same busy tables as the boards. */
export function demoFloorExtras(tickets: DemoTicket[], tables: Any[]) {
  const sessions: Any[] = [];
  const orders: Any[] = [];
  const seated = new Set<string>();
  for (const entry of tickets) {
    const table = tables.find((t) => String(t.table_number) === entry.tableNumber);
    if (!table || seated.has(table.id)) continue;
    seated.add(table.id);
    const sid = `demo-live-session-${entry.order.id}`;
    sessions.push({ id: sid, table_id: table.id, status: "active", created_at: entry.order.submitted_at,
      party_size: entry.partySize, demo_simulated: true });
    orders.push({ ...entry.order, table_session_id: sid });
  }
  return { sessions, orders };
}