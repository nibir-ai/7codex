import {type Book,type Dict,fetchLimited,https,isbn,list,record,str} from "./core.ts";
import {reserve,rpc} from "./http.ts";
export function conflictingEdition(isbn: string): Book | undefined {
  // Indiana University identifies Milicsi (iucat.iu.edu/iub/21840435).
  // UQ lists the same number for a Greek course book (iml.uq.edu.au/event/session/17117).
  if (isbn === "9780733426094") {
    return {
      isbn,
      editionStatus: "CONFLICT",
      notice:
        "This ISBN is used for different books. Check the title and ISBN on your book’s copyright page.",
    };
  }
}
const googleKey = () => Deno.env.get("GOOGLE_BOOKS_API_KEY") ?? "";

const openLibrary = () => Deno.env.get("CODEX_OPENLIBRARY_CONTACT") ?? Deno.env.get("MARGIN_OPENLIBRARY_CONTACT") ?? "";
const requestSignal = (signal: AbortSignal, timeout = 7200) =>
  AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
const json = async (url: URL, signal: AbortSignal, init?: RequestInit) =>
  record(JSON.parse(await fetchLimited(url, requestSignal(signal), init)));

function endpoint(base: string, fields: Record<string, string>): URL {
  const url = new URL(base);
  for (const [key, value] of Object.entries(fields)) {
    if (value) url.searchParams.set(key, value);
  }
  return url;
}

function bookIds(info: Dict): string[] {
  return list(info.industryIdentifiers).flatMap((item) => {
    const v = record(item);
    const id = ["ISBN_10", "ISBN_13"].includes(str(v.type))
      ? isbn(v.identifier)
      : null;
    return id ? [id] : [];
  });
}

async function googleBooks(id: string, market: string, signal: AbortSignal): Promise<Dict[]> {
  const key = googleKey();
  if (!key) return [];
  const payload = await json(
    endpoint("https://www.googleapis.com/books/v1/volumes", {
      q: "isbn:" + id,
      maxResults: "10",
      printType: "books",
      country: market,
      key,
    }),
    signal,
  );
  return list(payload.items).map(record).filter((value) => {
    const ids = bookIds(record(value.volumeInfo));
    return ids.length > 0 && ids.every((value) => value === id);
  });
}

function normalized(value: string): string {
  return value.toLowerCase().normalize("NFKC").replace(
    /[^\p{L}\p{M}\p{N}]+/gu,
    " ",
  ).trim();
}

function coverLink(value: unknown): string | undefined {
  const raw = str(value).replace(
    /^http:\/\/(books\.google\.com|books\.googleusercontent\.com)\//,
    "https://$1/",
  );
  const safe = https(raw);
  if (
    safe &&
    [
      "books.google.com",
      "books.googleusercontent.com",
      "covers.openlibrary.org",
    ].includes(safe.hostname)
  ) return safe.href;
}

function googleEdition(id: string, volume: Dict): Book {
  return {
    isbn: id,
    title: str(volume.title).slice(0, 300),
    author: list(volume.authors).map(str).filter(Boolean).join(", ")
      .slice(0, 220),
    genre: list(volume.categories).map(str).filter(Boolean).slice(0,3).join(" / ").slice(0,220) || undefined,
    language: str(volume.language).slice(0, 12) || undefined,
    publisher: str(volume.publisher).slice(0, 220) || undefined,
    publishedDate: str(volume.publishedDate).slice(0, 40) || undefined,
    pageCount: Number.isSafeInteger(volume.pageCount) && Number(volume.pageCount) > 0
      ? Number(volume.pageCount) : undefined,
    cover: coverLink(record(volume.imageLinks).thumbnail),
    source: "Google Books",
    summary: str(volume.description).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 1200),
  };
}

const searches = new Map<string, {until:number; books:Book[]}>();
export async function searchBooks(query: string, owner: string, market: string, signal: AbortSignal): Promise<Book[]> {
  const key = query.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
  const cached = searches.get(key);
  if (cached && cached.until > Date.now()) return cached.books;
  await reserve(owner, "search");
  const found = new Map<string, Book>();
  if (googleKey()) {
    try {
      const result = await json(endpoint("https://www.googleapis.com/books/v1/volumes", {
        q:query, printType:"books", maxResults:"16", key:googleKey(), country:market,
        fields:"items(volumeInfo(title,authors,industryIdentifiers,language,publisher,publishedDate,pageCount,imageLinks,description,categories))",
      }), requestSignal(signal, 3900));
      for(const item of list(result.items)) {
        const volume=record(record(item).volumeInfo), [id,...more]=bookIds(volume);
        if(id && str(volume.title) && more.every(value=>value===id) && !conflictingEdition(id) && !found.has(id))
          found.set(id,googleEdition(id,volume));
      }
    } catch { /* Try the edition index if the Google quota or network is unavailable. */ }
  }
  if (!found.size) {
    const result=await json(endpoint("https://openlibrary.org/search.json", {
      q:query,lang:"en",limit:"12",fields:"key,author_name,subject,editions,editions.title,editions.isbn,editions.cover_i",
    }),signal,{headers:{"User-Agent":"7codex/0.4"+(openLibrary()?" ("+openLibrary()+")":"")}});
    if(!Array.isArray(result.docs)) throw new Error("Catalog unavailable");
    for(const work of result.docs.map(record)) for(const edition of list(record(work.editions).docs).map(record)){
      const id=list(edition.isbn).map(isbn).find(value=>value && !conflictingEdition(value));
      if(!id||!str(edition.title)||found.has(id))continue;
      found.set(id,{isbn:id,title:str(edition.title).slice(0,300),author:list(work.author_name).map(str).join(", ").slice(0,220),
        genre:list(work.subject).map(str).filter(Boolean).slice(0,3).join(" / ").slice(0,220)||undefined,
        source:"Open Library",cover:Number.isSafeInteger(edition.cover_i)&&Number(edition.cover_i)>0?"https://covers.openlibrary.org/b/id/"+edition.cover_i+"-M.jpg":undefined});
    }
  }
  const books=[...found.values()];
  if(searches.size>=80)searches.delete(searches.keys().next().value!);
  searches.set(key,{until:Date.now()+600000,books});
  return books;
}

export async function lookupBook(
  id: string,
  signal: AbortSignal,
  market = "IN",
  owner?: string,
): Promise<Book> {
  const conflict = conflictingEdition(id);
  if (conflict) return conflict;
  const key = "book:" + market.toLowerCase() + ":v3:" + id;
  const cached = record(await rpc("codex_cache_get", { cache_key: key }));
  if (
    cached.isbn === id && cached.title && cached.editionStatus === "CONFIRMED"
  ) return cached as Book;
  if (owner) await reserve(owner, "lookup");
  let result: Book | undefined;
  let upstreamError = false;
  if (googleKey()) {
    try {
      const matches = await googleBooks(id, market, signal);
      const volume = record(matches[0]?.volumeInfo);
      const title = str(volume.title);
      if (title) {
        const conflict = matches.slice(1).some((row) => {
          const otherTitle = str(record(row.volumeInfo).title);
          return otherTitle && normalized(otherTitle) !== normalized(title);
        });
        if (conflict) {
          return {
            isbn: id,
            editionStatus: "CONFLICT",
            notice: "Google Books returned conflicting titles for this ISBN.",
          };
        }
        result = googleEdition(id, volume);
      }
    } catch {
      upstreamError = true;
    }
  }
  if (!result && openLibrary()) {
    try {
      const rows = await json(
        endpoint("https://openlibrary.org/api/books", {
          bibkeys: "ISBN:" + id,
          format: "json",
          jscmd: "data",
        }),
        signal,
        { headers: { "User-Agent": "7codex (" + openLibrary() + ")" } },
      );
      const book = record(rows["ISBN:" + id]);
      const identifiers = [
        ...list(record(book.identifiers).isbn_13),
        ...list(record(book.identifiers).isbn_10),
      ].map((value) => isbn(value));
      const valid = identifiers.length > 0 && identifiers.every((value) => value === id);
      if (valid && str(book.title)) {
        result = {
          isbn: id,
          title: str(book.title).slice(0, 300),
          author: list(book.authors).map((v) => str(record(v).name)).filter(
            Boolean,
          ).join(", ").slice(0, 220),
          cover: coverLink(record(book.cover).medium),
          genre: list(book.subjects).map(v=>str(record(v).name)).filter(Boolean).slice(0,3).join(' / ').slice(0,220)||undefined,
          publisher: list(book.publishers).map((p) => str(record(p).name)).filter(Boolean).join(", ").slice(0, 220) || undefined,
          publishedDate: str(book.publish_date).slice(0, 40) || undefined,
          pageCount: Number.isSafeInteger(book.number_of_pages) && Number(book.number_of_pages) > 0
            ? Number(book.number_of_pages) : undefined,
          source: "Open Library",
        };
      }
    } catch {
      upstreamError = true;
    }
  }
  if (result) {
    result.editionStatus = "CONFIRMED";
    await rpc("codex_cache_set", { cache_key: key, value: result, ttl: 86400 }).catch(() => {});
    return result;
  }
  return {
    isbn: id,
    editionStatus: "UNCONFIRMED",
    notice: !googleKey() && !openLibrary()
      ? "Book lookup sources are not configured."
      : upstreamError
      ? "Book sources could not complete this lookup."
      : "No exact ISBN was found in the sources checked.",
  };
}

