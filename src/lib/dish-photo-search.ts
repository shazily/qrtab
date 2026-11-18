export const PHOTO_PAGE_SIZE = 12;

export function dishArticleMatches(title: string, query: string) {
  const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/);
  const titleWords = new Set(words(title));
  return words(query).every((word) => titleWords.has(word));
}

export function photoSearchOffset(page: number) {
  return Math.max(0, Math.floor(page)) * PHOTO_PAGE_SIZE;
}