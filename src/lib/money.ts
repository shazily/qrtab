export const money = (value: number) =>
  `AED ${Number(value).toLocaleString("en-AE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;