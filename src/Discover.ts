import { renderScreen } from "./screenHost";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookmarkPlus, LoaderCircle } from "lucide-react";
import { catalog, searchEditions } from "./catalog";
import { generalCatalog, saveGeneralCatalog } from "./storage";
import { Cover } from "./UI";
import {
  minimumTasteBooks,
  rankDiscoveries,
  rankShelf,
  tasteColor,
  type readingTaste,
} from "./recommendations";
import { message, type Book, type Library } from "./types";

// These requests are identical for every reader. All ranking happens after they return.
const subjects = ["subject:fiction", "subject:nonfiction"];
const catalogLifetime = 24 * 60 * 60 * 1000;
const pageSize = 8;
export type DiscoveryView = { pool?: Book[]; limit?: number; top?: number; focus?: string };

function useDiscoveryCatalog(view: DiscoveryView) {
  const [pool, setPool] = useState<Book[]>(view.pool ?? []);
  const [online, setOnline] = useState(navigator.onLine);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setBusy(false);
      setNotice("");
      // 0.4 stored both subjects in a single "general" record.
      const [legacy, ...stored] = await Promise.all(
        ["general", ...subjects].map((id) => generalCatalog(id).catch(() => undefined)),
      );
      if (signal.aborted) return;
      const groups = stored.map((record) => record?.books ?? []);
      function showAvailable() {
        const books: Book[] = [];
        const longest = Math.max(...groups.map((group) => group.length));
        for (let i = 0; i < longest; i++) {
          for (const group of groups) if (group[i]) books.push(group[i]);
        }
        if (legacy && groups.some((group) => !group.length)) books.push(...legacy.books);
        if (books.length) {
          view.pool = books;
          setPool(books);
        }
      }
      showAvailable();
      if (!online) return;
      const stale = subjects
        .map((query, index) => ({ query, index }))
        .filter(
          ({ index }) =>
            refresh || Date.now() - (stored[index]?.updated ?? legacy?.updated ?? 0) >= catalogLifetime,
        );
      if (!stale.length) return;
      setBusy(true);
      const results = await Promise.allSettled(
        stale.map(async ({ query, index }) => {
          const books = await searchEditions(query, signal);
          if (!books.length) throw Error("Empty catalog");
          if (signal.aborted) return;
          groups[index] = books;
          await saveGeneralCatalog(query, books).catch(() => {});
        }),
      );
      if (signal.aborted) return;
      showAvailable();
      if (results.some((result) => result.status === "rejected")) {
        setNotice("Couldn’t refresh the whole catalog. Showing the books available on this device.");
      }
      setBusy(false);
    }
    void load();
    return () => controller.abort();
  }, [view, online, refresh]);

  return { pool, busy, online, notice, refresh: () => setRefresh((count) => count + 1) };
}

type DiscoverProps = {
  library: Library;
  taste: ReturnType<typeof readingTaste>;
  cache: Map<string, Book[]>;
  view: DiscoveryView;
  open: (book: Book) => void;
  wishlist: (book: Book) => Promise<void>;
};

export function Discover({ library, taste, cache, view, open, wishlist }: DiscoverProps) {
  const catalogState = useDiscoveryCatalog(view);
  const { pool, busy, online, notice } = catalogState;
  const [limit, setLimit] = useState(view.limit ?? pageSize);
  const [saving, setSaving] = useState("");
  const [feedback, setFeedback] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const shelf = useMemo(() => rankShelf(library.books, taste), [library.books, taste]);
  const picks = useMemo(
    () => rankDiscoveries([...cache.values()].flat().concat(pool, catalog), library, taste),
    [cache, pool, library.books, taste],
  );

  useLayoutEffect(() => {
    if (!view.focus) return;
    const frame = requestAnimationFrame(() => {
      const dialog = body.current?.closest("dialog");
      dialog
        ?.querySelector<HTMLButtonElement>('[data-pick="' + view.focus + '"]')
        ?.focus({ preventScroll: true });
      if (dialog) dialog.scrollTop = view.top ?? 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

  function details(book: Book) {
    view.focus = book.isbn;
    view.top = body.current?.closest("dialog")?.scrollTop;
    open(book);
  }

  async function addToWishlist(book: Book) {
    if (saving) return;
    setSaving(book.isbn);
    setFeedback("");
    try {
      await wishlist(book);
      setFeedback(book.title + " added to your wishlist.");
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setSaving("");
    }
  }

  function bindPick({ book, match }: (typeof picks)[number]) {
    return {
      book,
      caption: [book.author, "owned" in book && (book.owned ? "Owned" : "Wishlist")]
        .filter(Boolean)
        .join(" · "),
      match,
      matchStyle: match && { color: tasteColor(match.percent) },
      open: () => details(book),
      save: () => void addToWishlist(book),
      saveLabel: "Add " + book.title + " to wishlist",
      saving: saving === book.isbn,
    };
  }

  return renderScreen("discovery", {
    body,
    cover: Cover,
    bookmark: BookmarkPlus,
    spinner: LoaderCircle,
    readCount: taste.length,
    minimum: minimumTasteBooks,
    feedback,
    shelf: shelf.map(bindPick),
    picks: picks.slice(0, limit).map(bindPick),
    hasShelf: shelf.length > 0,
    hasPicks: picks.length > 0,
    hasMore: limit < picks.length,
    busy,
    saving: Boolean(saving),
    online,
    notice,
    refresh: catalogState.refresh,
    more: () => {
      view.limit = limit + pageSize;
      setLimit(view.limit);
    },
  });
}
