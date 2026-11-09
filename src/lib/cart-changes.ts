export type CartLine = { id: string; menu_item_id: string; variant_name?: string | null; quantity: number };
export type CartChange = { id: string; menu_item_id: string; variant_name?: string | null; delta: number };
export function matchingCartLine<T extends CartLine>(lines: T[], change: Pick<CartChange, "menu_item_id" | "variant_name">) {
  return lines.find(line => line.menu_item_id === change.menu_item_id && (line.variant_name ?? null) === (change.variant_name ?? null));
}
export function applyCartChanges<T extends CartLine>(lines: T[], changes: CartChange[]): T[] {
  const next = lines.map(line => ({ ...line }));
  for (const change of changes) {
    const line = matchingCartLine(next, change);
    if (line) line.quantity = Math.max(0, line.quantity + change.delta);
  }
  return next.filter(line => line.quantity > 0);
}