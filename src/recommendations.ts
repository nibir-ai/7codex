import { recommendation } from "./core";
import type { Book, Entry, Library } from "./types";

export const minimumTasteBooks = 3;
type History = { key: string; weight: number }[];
type Match = { percent: number; count: number; reason: string };
type Pick = { index: number; match: Match | null };
const dayMs = 86_400_000;
const colors = [
  [255, 137, 141],
  [245, 197, 99],
  [113, 213, 156],
] as const;

export function tasteColor(percent: number) {
  const value = Math.max(0, Math.min(100, percent));
  const band = value < 50 ? 0 : 1,
    t = value / 50 - band;
  return "rgb(" + colors[band].map((v, i) => Math.round(v + (colors[band + 1][i] - v) * t)).join(", ") + ")";
}
function identity({ isbn, title, author }: Book) {
  return { isbn, title, author };
}
function metadata(book: Book) {
  return { ...identity(book), genre: book.genre, summary: book.summary };
}
function reading(book: Entry) {
  return {
    ...metadata(book),
    status: book.status,
    lastReadAt: book.lastReadAt,
    currentPage: book.currentPage,
    owned: book.owned,
    want: book.want,
    priority: book.priority,
    reaction: book.reaction,
    reactionAt: book.reactionAt,
  };
}
export function workKey(book: Book) {
  return recommendation<string>(0, { book: identity(book) });
}
export function readingTaste(library: Library, now = new Date()) {
  const logs: Record<number, string[]> = {};
  for (const [date, ids] of Object.entries(library.activity)) {
    const day = Date.parse(date + "T00:00:00Z") / dayMs;
    if (Number.isInteger(day)) logs[day] = ids;
  }
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / dayMs;
  return recommendation<History>(1, { books: library.books.map(reading), logs, today });
}
export function tasteMatch(book: Book, history: History) {
  return recommendation<Match | null>(2, { book: metadata(book), history });
}
export function rankShelf(books: Entry[], history: History) {
  return recommendation<Pick[]>(4, { books: books.map(reading), history }).map((row) => ({
    book: books[row.index],
    match: row.match,
  }));
}
export function rankDiscoveries(books: Book[], library: Library, history: History) {
  return recommendation<Pick[]>(3, {
    books: books.map(metadata),
    saved: library.books.map(identity),
    history,
  }).map((row) => ({ book: books[row.index], match: row.match }));
}
