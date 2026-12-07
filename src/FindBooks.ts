import { renderScreen } from "./screenHost";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Globe2, Keyboard, LoaderCircle, ScanLine, Search } from "lucide-react";
import { cacheBook } from "./storage";
import { catalog, searchEditions } from "./catalog";
import { matchesBook, searchTerms, shelfLabel, titleRelevance, words } from "./shelf";
import { Cover } from "./UI";
import type { Book, Entry } from "./types";

function BookResults({
  heading,
  books,
  pick,
  label,
  sizes,
}: {
  heading?: string;
  books: Book[];
  pick: (book: Book) => void;
  label: (book: Book) => string;
  sizes?: Record<string, number>;
}) {
  const [increment, setLimit] = useState(16);
  const limit = heading && sizes ? (sizes[heading] ?? 16) : increment;
  if (!books.length) return null;
  return renderScreen("find_books_book_results", {
    whenHeading: heading && { heading },
    rowsBooksSlice0Limit: books
      .slice(0, limit)
      .map((book) => ({
        bookIsbn: book.isbn,
        buttonOnClick: () => pick(book),
        cover: Cover,
        book,
        bookTitle: book.title,
        bookAuthor: book.author,
        editionLineText: label(book),
      })),
    whenBooksLengthLimit: books.length > limit && {
      quietOnClick: () => {
        if (heading && sizes) sizes[heading] = limit + 24;
        setLimit(limit + 24);
      },
    },
  });
}

export function BookPicker({
  heading,
  books,
  pick,
  autoFocus = false,
}: {
  heading: string;
  books: Entry[];
  pick: (book: Entry) => void;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const terms = searchTerms(query);
  const matches = books.filter((book) => matchesBook(book, terms));
  if (query.trim()) matches.sort((a, b) => titleRelevance(b, query) - titleRelevance(a, query));
  return renderScreen("find_books_book_picker", {
    heading,
    search: Search,
    autoFocus,
    query,
    filterBooksOnChange: ((e) => setQuery(e.target.value)) satisfies NonNullable<
      React.ComponentProps<"input">["onChange"]
    >,
    bookResults: BookResults,
    matches,
    bookResultsPick: ((book) => pick(book as Entry)) satisfies NonNullable<
      React.ComponentProps<typeof BookResults>["pick"]
    >,
    bookResultsLabel: ((book) => shelfLabel(book as Entry)) satisfies NonNullable<
      React.ComponentProps<typeof BookResults>["label"]
    >,
    whenMatchesLength: !matches.length && {},
  });
}

export function FindBooks({
  books,
  query,
  setQuery,
  cache,
  pick,
  scan,
  view,
}: {
  books: Entry[];
  query: string;
  setQuery: (query: string) => void;
  cache: Map<string, Book[]>;
  pick: (book: Book) => void;
  scan: (initialIsbn?: string) => void;
  view: { top: number; focus: string; sizes: Record<string, number> };
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const dialog = body.current?.closest("dialog");
    if (!dialog) return;
    const restore = () => {
      if (view.focus)
        dialog
          .querySelector<HTMLElement>('[data-result-isbn="' + view.focus + '"]')
          ?.focus({ preventScroll: true });
      dialog.scrollTop = view.top;
    };
    const raf = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(raf);
  }, [view]);
  function openResult(book: Book) {
    view.top = body.current?.closest("dialog")?.scrollTop ?? 0;
    view.focus = book.isbn;
    pick(book);
  }
  useEffect(() => () => controller.current?.abort(), []);
  const terms = searchTerms(query),
    key = words(query),
    catalogQuery = query.trim() || "subject:fiction";
  const cacheKey = key || "browse:fiction",
    online = cache.get(cacheKey);
  const code = terms.length === 1 && /^97[89]\d{10}$/.test(terms[0]) ? terms[0] : "";
  const saved = books.filter((book) => matchesBook(book, terms, book.reason));
  if (key) saved.sort((a, b) => titleRelevance(b, query) - titleRelevance(a, query));
  const present = new Set(books.map((book) => book.isbn));
  const bundled = terms.length
    ? catalog.filter((book) => !present.has(book.isbn) && matchesBook(book, terms))
    : [];
  const local = new Set(saved.map((book) => book.isbn));
  const available = new Set(bundled.map((book) => book.isbn));
  const remote = online?.filter((book) => !local.has(book.isbn) && !available.has(book.isbn)) ?? [];
  function edit(value: string) {
    controller.current?.abort();
    controller.current = null;
    view.sizes = {};
    view.focus = "";
    view.top = 0;
    setBusy(false);
    setError("");
    setQuery(value);
  }
  const runSearch = useRef<() => void>(() => {});
  useEffect(() => {
    if (code || online || (key.length > 0 && key.length < 3)) return;
    const timer = setTimeout(() => runSearch.current(), key ? 620 : 100);
    return () => clearTimeout(timer);
  }, [cacheKey, code, online]);
  async function submit() {
    if (code) {
      const found = [...saved, ...bundled].find((book) => book.isbn === code);
      if (found) openResult(found);
      else {
        view.top = body.current?.closest("dialog")?.scrollTop ?? 0;
        scan(code);
      }
      return;
    }
    if ((key.length > 0 && key.length < 2) || busy || online || controller.current) return;
    if (!navigator.onLine) {
      setError("You’re offline. Your shelf and the built-in catalog are available.");
      return;
    }
    setBusy(true);
    setError("");
    const request = new AbortController();
    controller.current = request;
    try {
      const found = await searchEditions(catalogQuery, request.signal);
      if (!request.signal.aborted) {
        if (cache.size >= 24) cache.delete(cache.keys().next().value!);
        cache.set(cacheKey, found);
      }
    } catch (err) {
      if (!request.signal.aborted)
        setError(
          err instanceof Error && /quota|incomplete|couldn’t/.test(err.message)
            ? err.message
            : "The online catalog couldn’t be reached. Try again or enter an ISBN.",
        );
    } finally {
      if (controller.current === request) {
        controller.current = null;
        if (!request.signal.aborted) setBusy(false);
      }
    }
  }
  runSearch.current = () => {
    if (!code) void submit();
  };
  return renderScreen("book_search", {
    body,
    search: Search,
    formOnSubmit: ((e) => {
      e.preventDefault();
      void submit();
    }) satisfies NonNullable<React.ComponentProps<"form">["onSubmit"]>,
    inputAutoFocus: !view.focus,
    query,
    inputOnChange: ((e) => edit(e.target.value)) satisfies NonNullable<
      React.ComponentProps<"input">["onChange"]
    >,
    whenCode: code && { keyboard: Keyboard },
    bookResults: BookResults,
    viewSizes: view.sizes,
    saved,
    openResult,
    bookResultsLabel: ((book) => shelfLabel(book as Entry)) satisfies NonNullable<
      React.ComponentProps<typeof BookResults>["label"]
    >,
    bundled,
    bookResultsLabel2: ((book) => "ISBN " + book.isbn) satisfies NonNullable<
      React.ComponentProps<typeof BookResults>["label"]
    >,
    whenBusy: busy && { loaderCircle: LoaderCircle },
    whenError: error && { error, secondaryFullOnClick: () => void submit(), globe2: Globe2 },
    bookResultsHeading: key ? "Catalog results" : "Explore fiction",
    remote,
    bookResultsPick: ((book) => {
      void cacheBook(book).catch(() => {});
      openResult(book);
    }) satisfies NonNullable<React.ComponentProps<typeof BookResults>["pick"]>,
    bookResultsLabel3: ((book) =>
      (book.source ? book.source + " · " : "") + "ISBN " + book.isbn) satisfies NonNullable<
      React.ComponentProps<typeof BookResults>["label"]
    >,
    whenOnlineRemoteLengthBundledLength: online &&
      !remote.length &&
      !bundled.length && {
        noticeText: local.size
          ? "No additional editions found."
          : "No editions with an ISBN found. Try a different title or author.",
      },
    whenKeyLength1LocalSizeBundled:
      key.length === 1 && !local.size && !bundled.length && !busy && !error && {},
    quietFullOnClick: () => {
      view.top = body.current?.closest("dialog")?.scrollTop ?? 0;
      scan();
    },
    scanLine: ScanLine,
  });
}
