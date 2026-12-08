import { isbn } from "./core";
import { dateKey, type Entry, type Library } from "./types";

/** Minimal, dependency-free CSV reader/writer for interoperability with
 *  Goodreads / StoryGraph exports. Parses RFC-4180 quoting. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); if (row.some((f) => f.trim() !== "")) rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, "").trim().toLowerCase());
  return rows.slice(1).map((cells) => {
    const out: Record<string, string> = {};
    headers.forEach((h, i) => { out[h] = (cells[i] ?? "").trim(); });
    return out;
  });
}

function csvField(v: string | number | undefined): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}

export function libraryToCsv(library: Library): string {
  const head = ["ISBN","Title","Author","Bookshelf","Exclusive Shelf","My Rating","Average Rating","Publisher","Date Added","Date Read","Read Count","Notes","Tags","Binding"];
  const lines = [head.join(",")];
  for (const b of library.books) {
    const shelf = b.status === "Finished" ? "read" : b.status === "Reading" ? "currently-reading" : b.want ? "to-read" : "to-read";
    lines.push([
      b.isbn, b.title, b.author, shelf, shelf,
      b.rating ?? "", "", "", "", b.lastReadAt ? dateKey(new Date(b.lastReadAt)) : "",
      "", b.reason ?? "", (b.tags ?? []).join(", "), "",
    ].map(csvField).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export interface ImportResult { library: Library; added: number; skipped: number }

const cleanIsbn = (raw: string): string => {
  const hit = raw.match(/97[89]\d{10}/);
  return hit ? isbn(hit[0]) : isbn(raw.replace(/[-\s]/g, ""));
};

function goodreadsEntry(row: Record<string, string>): Entry | null {
  const code = cleanIsbn(row["isbn"] ?? row["isbn13"] ?? row["isbn10"] ?? "");
  const title = (row["title"] ?? "").trim();
  if (!code || !title) return null;
  const author = (row["author"] ?? "").trim();
  const exclusive = (row["exclusive shelf"] ?? "").toLowerCase();
  const shelves = (row["bookshelves"] ?? "").toLowerCase();
  const rating = Number(row["my rating"] ?? "");
  const readDate = row["date read"] ?? "";
  const status: Entry["status"] =
    exclusive === "read" || readDate ? "Finished" : exclusive === "currently-reading" ? "Reading" : "Unread";
  const want = !status || (shelves.includes("to-read") && status === "Unread");
  const addedRaw = row["date added"] ?? "";
  const added = addedRaw && !Number.isNaN(Date.parse(addedRaw)) ? Date.parse(addedRaw) : Date.now();
  const tags = (row["bookshelves"] ?? "")
    .split(",").map((t) => t.trim()).filter((t) => t && t !== "to-read" && t !== "read" && t !== "currently-reading");
  return {
    isbn: code, title, author, summary: "", source: "Goodreads import",
    owned: status !== "Unread" || !want ? true : false,
    want: status === "Unread" && want,
    priority: 0, status,
    ...(rating >= 1 && rating <= 5 ? { rating } : {}),
    ...(tags.length ? { tags } : {}),
    reason: (row["notes"] ?? row["review"] ?? "").trim().slice(0, 600) || undefined,
    added,
    ...(readDate && !Number.isNaN(Date.parse(readDate)) ? { lastReadAt: Date.parse(readDate) } : {}),
  };
}

function storyGraphEntry(row: Record<string, string>): Entry | null {
  const code = cleanIsbn(row["isbn"] ?? "");
  const title = (row["title"] ?? "").trim();
  if (!code || !title) return null;
  const statusRaw = (row["read status"] ?? row["status"] ?? "").toLowerCase();
  const status: Entry["status"] =
    statusRaw.includes("finished") || statusRaw === "read" ? "Finished"
    : statusRaw.includes("reading") || statusRaw.includes("currently") ? "Reading" : "Unread";
  const rating = Number(row["star rating"] ?? row["rating"] ?? "");
  const addedRaw = row["date added"] ?? "";
  const added = addedRaw && !Number.isNaN(Date.parse(addedRaw)) ? Date.parse(addedRaw) : Date.now();
  const tags = [row["tags"] ?? row["genre"] ?? ""].join(",").split(",").map((t) => t.trim()).filter(Boolean);
  return {
    isbn: code, title, author: (row["authors"] ?? row["author"] ?? "").trim(), summary: "",
    source: "StoryGraph import",
    owned: status !== "Unread",
    want: status === "Unread",
    priority: 0, status,
    ...(rating >= 0.5 && rating <= 5 ? { rating: Math.round(rating * 2) / 2 } : {}),
    ...(tags.length ? { tags } : {}),
    added,
  };
}

/** Parse a Goodreads or StoryGraph CSV export into library entries.
 *  Rows without a valid ISBN or title are reported as skipped. */
export function importCsv(text: string, now = Date.now()): ImportResult {
  const rows = parseCsv(text);
  const isStoryGraph = rows.length > 0 && ("read status" in rows[0] || "star rating" in rows[0]);
  const books: Entry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const row of rows) {
    const entry = isStoryGraph ? storyGraphEntry(row) : goodreadsEntry(row);
    if (!entry || seen.has(entry.isbn)) { skipped++; continue; }
    seen.add(entry.isbn);
    books.push(entry);
  }
  void now;
  return { library: { books, notes: [], activity: {} }, added: books.length, skipped };
}

/** Merge an imported library into the current one; existing ISBNs win. */
export function mergeImport(current: Library, incoming: Library) {
  const owned = new Set(current.books.map((b) => b.isbn));
  const books = incoming.books.filter((b) => !owned.has(b.isbn));
  return {
    library: { ...current, books: [...current.books, ...books] },
    added: books.length,
    skipped: incoming.books.length - books.length,
  };
}
