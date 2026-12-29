// Never include query strings, table capabilities, staff pages or guest data.
export function analyticsPage(pathname: string): string | null {
  if (pathname === "/") return "https://qrtab.dufoodie.ae/";
  if (/^\/r\/[a-z0-9-]+\/?$/i.test(pathname)) {
    return `https://qrtab.dufoodie.ae${pathname}`;
  }
  return null;
}

export function validMeasurementId(value: string | undefined): string | null {
  return value && /^G-[A-Z0-9]{10}$/.test(value) ? value : null;
}