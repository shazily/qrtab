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