export const money = (value: number) =>
  `AED ${Number(value).toLocaleString("en-AE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
/** ISO code for the single currency menus are priced in. */
export const CURRENCY_CODE = "AED";
