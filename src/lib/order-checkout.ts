type Line = { id: string; menu_item_id: string | null; quantity: number; unit_price: number | string };
export function reviewedCartKey(lines: Line[]) {
  return JSON.stringify(lines.map((l) => [l.id, l.menu_item_id, l.quantity, Number(l.unit_price)]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
}
export function requireReviewedCart(lines: Line[], reviewed: string) {
  if (!lines.length) throw new Error("Your order is empty");
  if (reviewed !== reviewedCartKey(lines)) throw new Error("Your order changed. Please review the updated items before confirming.");
}
export function optionalCourse(item: { name: string; group_tag?: string | null }) {
  const name = `${item.group_tag ?? ""} ${item.name}`.toLowerCase();
  if (/\b(coffee|espresso|cappuccino|latte|americano|mocha|tea|chai)\b/.test(name)) return "coffee";
  if (/\b(dessert|sweet|cake|ice cream|kulfi|rabri|kheer|halwa|pudding|gulab|jalebi)\b/.test(name)) return "dessert";
  if (/\b(drink|drinks|beverage|juice|lassi|water|cola|soda|soft drinks|lemonade|pakola|milkshake)\b/.test(name)) return "drink";
  return null;
}
type Pairable = { id: string; name: string; group_tag?: string | null; is_spicy?: boolean | null; price?: number | string | null };
type CoOrder = { item_a: string; item_b: string; co_orders: number | string };
/** Rank a course's candidates by what guests actually ordered with this cart, then spice/cooling and price fit. */
export function rankCartExtras<T extends Pairable>(candidates: T[], cart: Pairable[], learned: CoOrder[] = [], limit = 2): T[] {
  const ids = new Set(cart.map((c) => c.id));
  const spicy = cart.some((c) => c.is_spicy || /\b(spicy|chilli|chili|tikka|karahi|masala|bbq)\b/i.test(c.name));
  const avg = cart.length ? cart.reduce((s, c) => s + Number(c.price ?? 0), 0) / cart.length : 0;
  const score = (i: T) => {
    let s = learned.reduce((t, l) => t + (ids.has(l.item_a) && l.item_b === i.id ? Number(l.co_orders) * 10 : 0), 0);
    if (spicy && /\b(lassi|lemonade|mint|juice|milkshake|kulfi|ice cream|rabri)\b/i.test(i.name)) s += 5;
    if (avg && Number(i.price ?? 0) <= avg) s += 1;
    return s;
  };
  return candidates.filter((i) => !ids.has(i.id)).map((i, n) => ({ i, s: score(i), n })).sort((a, b) => b.s - a.s || a.n - b.n).slice(0, limit).map((x) => x.i);
}
