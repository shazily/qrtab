export function countableSalesLines<T extends { status: string }>(lines: T[]): T[] {
  return lines.filter((line) => line.status !== "cancelled" && line.status !== "unavailable");
}