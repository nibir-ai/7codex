import { isbn } from "./core";
import { dateKey, type Book, type Entry, type Library, type Status } from "./types";

export function words(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
}

export function searchTerms(query: string) {
  const code = query.length <= 60 ? isbn(query.trim().replace(/^isbn(?:[- ]?1[03])?[:\s]*/i, "")) : "";
  return code ? [code] : words(query).split(/\s+/).filter(Boolean);
}

export function noteSearch(query: string) {
  const reference = /\b(?:page\s+|p\.\s*)(\d{1,5})\b/i.exec(query);
  return {
    page: reference ? Number(reference[1]) : undefined,
    terms: searchTerms(reference ? query.replace(reference[0], " ") : query),
  };
}

export function matchesBook(book: Book, terms: string[], extra = "") {
  const e = book as Partial<Entry>;
  const haystack = words([book.title, book.author, extra, (e.tags ?? []).join(" "), e.location ?? "", e.lentTo ?? "", e.borrowedFrom ?? ""].join(" "));
  return terms.every(term => haystack.includes(term) || (term.length >= 4 && book.isbn.includes(term)));
}

export function titleRelevance(book:Book,query:string) {
  const title=words(book.title),needle=words(query);
  return title===needle?3:title.startsWith(needle)?2:title.includes(needle)?1:0;
}

export function shelfLabel(book: Entry) {
  const bits: string[] = [];
  if (book.owned) bits.push(book.status + (book.currentPage && book.status === "Reading" ? " · Page " + book.currentPage : ""));
  else bits.push(book.want ? "Wishlist · " + book.priority + "/5" : "Unowned");
  if (book.status !== "Unread" && !book.owned) bits.push(book.status);
  if (book.lentTo) bits.push("Lent to " + book.lentTo);
  else if (book.borrowedFrom) bits.push("Borrowed");
  if (book.rating) bits.push("★ " + book.rating);
  return bits.join(" · ");
}

export function readingQueue(library: Library) {
  const recent = new Map<string, string>();
  for (const [day, ids] of Object.entries(library.activity)) {
    for (const id of ids) if (day > (recent.get(id) ?? "")) recent.set(id, day);
  }
  const lastDay = (book: Entry) => {
    const session = book.lastReadAt ? dateKey(new Date(book.lastReadAt)) : "";
    const log = recent.get(book.isbn) ?? "";
    return session > log ? session : log;
  };
  return library.books.filter(book => book.status === "Reading" || (book.owned && book.status === "Unread")).sort((a, b) =>
    Number(b.status === "Reading") - Number(a.status === "Reading") ||
    lastDay(b).localeCompare(lastDay(a)) || (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0) ||
    b.added - a.added || a.title.localeCompare(b.title));
}

export const byPriority = (a: Entry, b: Entry) =>
  b.priority - a.priority || b.added - a.added || a.title.localeCompare(b.title);

export function bookmark(page: string, total: string, status: Status) {
  const totalPages = total === "" ? undefined : Number(total);
  let currentPage = status === "Unread" || page === "" ? undefined : Number(page);
  if (status === "Finished" && totalPages) currentPage = totalPages;
  if ((totalPages !== undefined && (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 99999)) ||
      (currentPage !== undefined && (!Number.isInteger(currentPage) || currentPage < 0 || currentPage > (totalPages ?? 99999)))) {
    throw Error("Use whole page numbers. Your current page must fit within the book.");
  }
  return {totalPages, currentPage, status: currentPage && currentPage === totalPages ? "Finished" as const : status};
}
