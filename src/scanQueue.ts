const KEY = "7codex.scanQueue";
/** ISBNs scanned while offline (or whose lookup failed), retried on reconnect. */
export function pendingIsbns(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]") as string[]; }
  catch { return []; }
}
export function queueIsbn(code: string) {
  const list = pendingIsbns();
  if (!list.includes(code)) {
    list.push(code);
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(-200))); } catch { /* storage full/unavailable */ }
  }
}
export function dequeueIsbn(code: string) {
  const list = pendingIsbns().filter((c) => c !== code);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

/** Work-key for "same work, different edition" detection: normalised title + first author. */
export const workKeyOf = (title: string, author: string) =>
  title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim()
  + "|" + author.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(",")[0].trim();

export type DuplicateHit =
  | { kind: "owned"; isbn: string; title: string }
  | { kind: "edition"; isbn: string; title: string }
  | { kind: "wishlist"; isbn: string; title: string }
  | { kind: "lent"; isbn: string; title: string; to: string }
  | { kind: "clear"; isbn: string; title: string }
  | null;

export interface ShelfBookLike { isbn: string; title: string; author: string; owned?: boolean; want?: boolean; lentTo?: string }

/** Check a candidate edition against the shelf: exact ISBN, owned, wishlist, lent, same-work-other-edition.
 *  Returns a "clear" verdict (not null) when title/author are known and
 *  nothing matches — the shopper gets a positive "not on your shelf" answer. */
export function duplicateCheck(candidate: { isbn: string; title: string; author: string }, shelf: ShelfBookLike[]): DuplicateHit {
  const exact = shelf.find((b) => b.isbn === candidate.isbn);
  if (exact) {
    if (exact.lentTo) return { kind: "lent", isbn: exact.isbn, title: exact.title, to: exact.lentTo };
    return { kind: "owned", isbn: exact.isbn, title: exact.title };
  }
  const key = workKeyOf(candidate.title, candidate.author);
  const sameWork = shelf.find((b) => workKeyOf(b.title, b.author) === key);
  if (sameWork) {
    if (sameWork.lentTo) return { kind: "lent", isbn: sameWork.isbn, title: sameWork.title, to: sameWork.lentTo };
    if (!sameWork.owned && sameWork.want) return { kind: "wishlist", isbn: sameWork.isbn, title: sameWork.title };
    return { kind: "edition", isbn: sameWork.isbn, title: sameWork.title };
  }
  return candidate.title.trim() ? { kind: "clear", isbn: candidate.isbn, title: candidate.title } : null;
}

export function duplicateMessage(hit: NonNullable<DuplicateHit>): string {
  switch (hit.kind) {
    case "owned": return "You already own “" + hit.title + "”.";
    case "edition": return "You own another edition of “" + hit.title + "”.";
    case "wishlist": return "“" + hit.title + "” is on your wishlist.";
    case "lent": return "“" + hit.title + "” is lent to " + hit.to + ".";
    case "clear": return "Not on your shelf — safe to buy.";
  }
}

/** Transient metadata fetched for queued ISBNs, keyed by ISBN in localStorage. */
export function cachedMeta(code: string): { title: string; author: string } | null {
  try {
    const all = JSON.parse(localStorage.getItem("7codex.scanMeta") || "{}");
    return all[code] ?? null;
  } catch { return null; }
}
export function cacheMeta(code: string, meta: { title: string; author: string }) {
  try {
    const all = JSON.parse(localStorage.getItem("7codex.scanMeta") || "{}");
    all[code] = meta;
    localStorage.setItem("7codex.scanMeta", JSON.stringify(all));
  } catch { /* ignore */ }
}
