import { renderScreen } from "./screenHost";
import { GuideEvent, GuideStep, ReaderTour, useReaderTour } from "./Guide";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  Flame,
  Grid2X2,
  LayoutDashboard,
  LibraryBig,
  NotebookPen,
  Plus,
  ScanLine,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { Brand, Mark, colors } from "./Identity";
import { Onboarding, spring } from "./Onboarding";
import { AccountPage } from "./AccountPage";
import { Activity, Desk } from "./Reading";
import { LogBook } from "./LogBook";
import { ShelfOrder } from "./ShelfOrder";
import { useSheets } from "./useSheets";
import { readingTaste, tasteMatch } from "./recommendations";
import { Discover, type DiscoveryView } from "./Discover";
import { useReadingWidgets } from "./widgets";
import { BookForm, BookmarkEditor, type NoteDraft } from "./Forms";
import { BookPicker, FindBooks } from "./FindBooks";
import { byPriority, matchesBook, noteSearch, readingQueue, searchTerms } from "./shelf";
import { Scanner } from "./Scanner";
import { BookCard, Cover, Dialog, Empty } from "./UI";
import { draftPrefs, onboardingDone, onlineAccount, useReader } from "./reader";
import {
  dateKey,
  defaults,
  haptic,
  message,
  type Book,
  type Entry,
  type Library,
  type Note,
  type Preferences,
} from "./types";

const routes = [
  { id: "room", label: "Reading desk", short: "Desk", Icon: LayoutDashboard },
  { id: "library", label: "Library", short: "Library", Icon: LibraryBig },
  { id: "activity", label: "Activity", short: "Activity", Icon: Flame },
  { id: "notebook", label: "Notebook", short: "Notes", Icon: NotebookPen },
  { id: "account", label: "Account", short: "Account", Icon: UserRound },
] as const;
type Page = (typeof routes)[number]["id"];
type BookOrigin = "search" | "discover";
type Modal =
  | {
      kind: "book";
      book: Book;
      notes?: boolean;
      noteId?: string;
      from?: BookOrigin;
      scanned?: boolean;
      original?: Entry;
    }
  | { kind: "log"; day: string; isbn?: string; choosing?: boolean }
  | { kind: "scan"; initialIsbn?: string; fromSearch?: boolean }
  | { kind: "search" }
  | { kind: "discover"; view: DiscoveryView }
  | { kind: "bookmark"; book: Entry }
  | { kind: "pick"; purpose: "desk" | "note" };
const deletionRequested = () =>
  new URLSearchParams(location.search).get("manage") === "delete" ||
  sessionStorage.getItem("7codex.deleteIntent") === "yes";
const route = (): Page =>
  deletionRequested()
    ? "account"
    : routes.find((r) => r.id === location.hash.slice(1))?.id ||
      (location.hash === "#wishlist" ? "library" : "room");
const filters = ["All books", "Owned", "Unread", "Reading", "Finished", "Wishlist", "Unowned"];
export function App() {
  const guide = useReaderTour();
  const reader = useReader(),
    a = reader.account,
    [page, P] = useState<Page>(route),
    [filter, F] = useState(location.hash === "#wishlist" ? "Wishlist" : "All books"),
    [sort, Sort] = useState("default"),
    [search, Q] = useState(""),
    [now, N] = useState(() => new Date()),
    [toast, T] = useState(""),
    [tour, Replay] = useState(false),
    [setup, U] = useState(draftPrefs);
  const lastFocus = useRef<HTMLElement | null>(null);
  const sheets = useSheets<Modal>(() =>
    requestAnimationFrame(
      () => lastFocus.current?.isConnected && lastFocus.current.focus({ preventScroll: true }),
    ),
  );
  const modal = sheets.current;
  const searchView = useRef({ top: 0, focus: "", sizes: {} as Record<string, number> });
  const [deleteIntent, setDeleteIntent] = useState(() => {
    if (deletionRequested()) {
      sessionStorage.setItem("7codex.deleteIntent", "yes");
      return true;
    }
    return false;
  });
  const [shelfQuery, setShelfQuery] = useState(""),
    [noteQuery, setNoteQuery] = useState("");
  const identity = a ? (onlineAccount(a) ? a.cloudId : "device:" + a.email) : "";
  const taste = useMemo(
    () => (a ? readingTaste(a.library, now) : []),
    [a?.library.books, a?.library.activity, dateKey(now)],
  );
  const drafts = useMemo(() => new Map<string, NoteDraft>(), [identity]);
  const searchCache = useMemo(() => new Map<string, Book[]>(), [identity]);
  const [deskChoice, chooseDesk] = useState({ reader: "", isbn: "" });
  const [acquiring, setAcquiring] = useState("");
  useEffect(() => {
    setShelfQuery("");
    setNoteQuery("");
    Q("");
    Sort("default");
    F(location.hash === "#wishlist" ? "Wishlist" : "All books");
    chooseDesk({ reader: "", isbn: "" });
    sheets.dismiss();
  }, [identity]);
  const introBack = useRef<() => boolean>(() => false),
    saving = useRef(false);
  const prefs = tour || !a ? setup : a.library.preferences || defaults;
  const notify = useCallback((s: string) => T(s), []);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", colors[prefs.accent] || colors.iris);
    root.dataset.motion = prefs.motion ? "on" : "off";
    root.dataset.haptics = prefs.haptics ? "on" : "off";
  }, [prefs.accent, prefs.motion, prefs.haptics]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => T(""), 3600);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const n = () => N(new Date()),
      timer = setInterval(n, 30000);
    window.addEventListener("focus", n);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", n);
    };
  }, []);
  useEffect(() => {
    const fn = () => {
      if (location.hash === "#wishlist") F("Wishlist");
      P(route());
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    document.title = "7codex · " + (a ? routes.find((r) => r.id === page)!.label : "Reader setup");
  }, [page, a?.email]);
  function go(p: Page) {
    if (saving.current) return;
    P(p);
    if (location.hash !== "#" + p) location.hash = p;
    window.scrollTo(0, 0);
  }
  function open(m: Modal) {
    if (saving.current) return;
    if (!modal) lastFocus.current = document.activeElement as HTMLElement;
    if (m.kind === "search") {
      Q("");
      searchView.current = { top: 0, focus: "", sizes: {} };
    }
    if (modal?.kind === "scan" && m.kind === "book") sheets.replace(m);
    else sheets.push(m);
    if (m.kind === "discover") guide.send(GuideEvent.Discover);
  }
  function close() {
    if (!saving.current) sheets.back();
  }
  function book(b: Book, notes = false, noteId?: string, from?: BookOrigin, scanned = false) {
    const original = a?.library.books.find((entry) => entry.isbn === b.isbn);
    open({ kind: "book", book: original ?? b, notes, noteId, from, scanned, original });
  }
  useReadingWidgets(
    reader.ready,
    a?.library,
    deskChoice.reader === identity ? deskChoice.isbn : "",
    ({ action, isbn }) => {
      const target = a?.library.books.find((entry) => entry.isbn === isbn);
      if (action === "log") open({ kind: "log", day: dateKey(), isbn: target?.isbn });
      else if (action === "bookmark" && target) open({ kind: "bookmark", book: target });
      else if (action === "book" && target) book(target);
      else if (action === "scan") open({ kind: "scan" });
      else if (action === "activity" || action === "desk" || !target) {
        if (modal) sheets.dismiss();
        go(action === "activity" ? "activity" : "room");
      }
    },
  );
  function showShelf(f: string) {
    F(f);
    setShelfQuery("");
    go("library");
  }
  function updateSetup(v: Preferences) {
    U(v);
    localStorage.setItem("7codex.setup", JSON.stringify(v));
    localStorage.setItem("7codex.applySetup", "yes");
  }
  async function finishReplay() {
    if (a)
      try {
        await reader.change({ ...a.library, preferences: setup });
        Replay(false);
        notify("Preferences saved");
      } catch (e) {
        notify(message(e));
      }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        a &&
        !tour &&
        !document.querySelector("dialog[open]") &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        open({ kind: "search" });
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [a?.email, tour]);
  const nativeBack = useRef<() => void>(() => {});
  nativeBack.current = () => {
    if (a && !tour && !deleteIntent && guide.step !== GuideStep.Hidden && !modal) {
      guide.send(GuideEvent.Dismiss);
      return;
    }
    if (modal) close();
    else if (document.querySelector("dialog[open]"))
      (document.querySelector("dialog[open] .close") as HTMLButtonElement)?.click();
    else if ((!a || tour) && introBack.current()) return;
    else if (a && page !== "room") go("room");
    else void NativeApp.minimizeApp();
  };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener("backButton", () => nativeBack.current());
    return () => {
      void listener.then((x) => x.remove());
    };
  }, []);
  async function persistEntry(entry: Entry, original?: Entry) {
    if (!a || saving.current) throw Error("Your library is busy. Try saving again.");
    saving.current = true;
    try {
      const old = a.library.books.find((b) => b.isbn === entry.isbn),
        day = dateKey();
      if (!original && old) throw Error("This edition is already on your shelf. Reopen it to make changes.");
      if (
        original &&
        (!old ||
          (
            [
              "owned",
              "status",
              "want",
              "priority",
              "currentPage",
              "totalPages",
              "reason",
              "lastReadAt",
              "summary",
              "reaction",
              "reactionAt",
            ] as const
          ).some((key) => old[key] !== original[key]))
      )
        throw Error("This book changed. Reopen it to see the latest version.");
      const advanced = (entry.currentPage ?? 0) > (old?.currentPage ?? 0);
      const activity = advanced
        ? {
            ...a.library.activity,
            [day]: Array.from(new Set([...(a.library.activity[day] || []), entry.isbn])),
          }
        : a.library.activity;
      await reader.change({
        ...a.library,
        activity,
        books: [
          { ...old, ...entry, ...(advanced ? { lastReadAt: Date.now() } : {}) },
          ...a.library.books.filter((b) => b.isbn !== entry.isbn),
        ],
      });
      haptic();
    } finally {
      saving.current = false;
    }
  }
  async function saveEntry(entry: Entry, feedback = "Saved to your shelf", original?: Entry) {
    await persistEntry(entry, original);
    sheets.dismiss();
    notify(feedback);
  }
  async function wishlistPick(b: Book) {
    await persistEntry({ ...b, owned: false, want: true, status: "Unread", priority: 3, added: Date.now() });
    guide.send(GuideEvent.Saved);
  }
  async function acquire(b: Entry) {
    await saveEntry({ ...b, owned: true, want: false, priority: 0 }, "Moved to your owned shelf", b);
  }
  function addFromWishlist(b: Entry) {
    if (acquiring || saving.current) return;
    setAcquiring(b.isbn);
    void acquire(b)
      .catch((e) => notify(message(e)))
      .finally(() => setAcquiring(""));
  }
  function checkNote(original: Note) {
    const current = a?.library.notes.find((n) => n.id === original.id);
    if (
      !current ||
      current.text !== original.text ||
      current.photo !== original.photo ||
      current.page !== original.page ||
      current.edited !== original.edited
    )
      throw Error("This note changed. Reopen it to see the latest version.");
  }
  async function saveNote(n: Note, original?: Note) {
    if (!a) return;
    if (original) checkNote(original);
    const notes = original
      ? a.library.notes.map((row) => (row.id === n.id ? n : row))
      : [n, ...a.library.notes];
    await reader.change({ ...a.library, notes });
    notify(original ? "Note updated" : "Note saved");
    haptic();
  }
  async function removeNote(n: Note) {
    if (!a) return;
    checkNote(n);
    await reader.change({ ...a.library, notes: a.library.notes.filter((row) => row.id !== n.id) });
    notify("Note deleted");
  }
  async function removeEntry(b: Book) {
    if (!a) return;
    const l = a.library;
    const activity: Library["activity"] = {};
    for (const [day, ids] of Object.entries(l.activity)) {
      const kept = ids.filter((id) => id !== b.isbn);
      if (kept.length) activity[day] = kept;
    }
    await reader.change({
      ...l,
      activity,
      books: l.books.filter((e) => e.isbn !== b.isbn),
      notes: l.notes.filter((n) => n.isbn !== b.isbn),
    });
    drafts.delete(b.isbn);
    sheets.dismiss();
    notify("Book removed");
  }
  async function log(day: string, isbn: string, remove: boolean) {
    if (!a) return;
    const { library: l } = a,
      activity = { ...l.activity },
      ids = new Set(activity[day] || []);
    if (remove) ids.delete(isbn);
    else ids.add(isbn);
    if (ids.size) activity[day] = [...ids];
    else delete activity[day];
    await reader.change({
      ...l,
      activity,
      books: l.books.map((b) =>
        !remove && b.isbn === isbn
          ? {
              ...b,
              status: b.status === "Unread" ? "Reading" : b.status,
              ...(day === dateKey() ? { lastReadAt: Date.now() } : {}),
            }
          : b,
      ),
    });
    sheets.dismiss();
    if (!remove) haptic();
    notify(remove ? "Reading log removed" : "Reading day logged");
  }
  function nav(p: Page) {
    go(p);
    if (p === "library") guide.send(GuideEvent.Library);
    if (p === "activity") guide.send(GuideEvent.Activity);
    if (p === "notebook") guide.send(GuideEvent.Notebook);
  }
  useEffect(() => {
    if (!a || tour || deleteIntent || reader.recovery) return;
    if ((guide.step === GuideStep.Save || guide.step === GuideStep.Close) && !modal)
      guide.send(GuideEvent.Closed);
    if (
      (guide.step === GuideStep.Discover || guide.step === GuideStep.Wishlist) &&
      !modal &&
      page !== "library"
    )
      go("library");
  }, [guide.step, modal, page, identity, tour, deleteIntent, reader.recovery]);
  const wrap = (content: React.ReactNode) =>
    renderScreen("reader_root", {
      motionConfig: MotionConfig,
      motionConfigReducedMotion: prefs.motion ? "user" : "always",
      content,
      whenReaderFailure: reader.failure && {
        readerFailure: reader.failure,
        readerClearFailure: reader.clearFailure,
        x: X,
      },
      whenToast: toast && { toast, check: Check, dismissMessageOnClick: () => T(""), x: X },
    });
  if (!reader.ready) return renderScreen("reader_loading", { brand: Brand });
  if (!a || tour || reader.recovery)
    return wrap(
      renderScreen("reader_setup", {
        onboarding: Onboarding,
        onboardingReturning: !tour && (onboardingDone() || deleteIntent),
        readerRecovery: reader.recovery,
        tour,
        prefs,
        updateSetup,
        readerDeviceDone: reader.deviceDone,
        onboardingFinishReplay: () => void finishReplay(),
        onboardingOnBackRef: ((f) => {
          introBack.current = f;
        }) satisfies NonNullable<React.ComponentProps<typeof Onboarding>["onBackRef"]>,
      }),
    );
  const l = a.library,
    { books, notes } = l;
  const records = books
    .filter(
      (b) =>
        filter === "All books" ||
        (filter === "Owned"
          ? b.owned
          : filter === "Unowned"
            ? !b.owned
            : filter === "Wishlist"
              ? !b.owned && b.want
              : filter === "Unread"
                ? b.owned && b.status === "Unread"
                : b.status === filter),
    )
    .sort((x, y) =>
      sort === "title"
        ? x.title.localeCompare(y.title)
        : sort === "author"
          ? x.author.localeCompare(y.author) || x.title.localeCompare(y.title)
          : filter === "Wishlist" && sort === "default"
            ? byPriority(x, y)
            : y.added - x.added,
    );
  const bookIndex = new Map(books.map((b) => [b.isbn, b]));
  const shelfTerm = shelfQuery.trim(),
    noteTerm = noteQuery.trim(),
    shelfTerms = searchTerms(shelfTerm),
    noteFilter = noteSearch(noteTerm);
  const matches = records.filter((b) => matchesBook(b, shelfTerms, b.reason));
  const noteMatches = notes.filter((n) => {
    const b = bookIndex.get(n.isbn);
    return (
      b &&
      (noteFilter.page === undefined || n.page === noteFilter.page) &&
      matchesBook(b, noteFilter.terms, n.text + (n.page ? " page " + n.page : ""))
    );
  });
  function newNote() {
    if (books.length === 1) book(books[0], true);
    else open({ kind: "pick", purpose: "note" });
  }
  const active = routes.find((r) => r.id === page)!;
  return wrap(
    renderScreen("reader_workspace", {
      readerTour: !deleteIntent &&
        guide.step !== GuideStep.Hidden &&
        !(guide.step === GuideStep.Welcome && modal) && {
          component: ReaderTour,
          step: guide.step,
          send: guide.send,
          motion: prefs.motion,
        },
      brandHomeOnClick: () => go("room"),
      brand: Brand,
      rowsRoutesFilterRRIdAccount: routes
        .filter((r) => r.id !== "account")
        .map((r) => ({
          rId: r.id,
          buttonAriaCurrent: page === r.id ? "page" : undefined,
          buttonOnClick: () => nav(r.id),
          whenPageRId: page === r.id && { motionSpan: motion.span, spring },
          rIcon: r.Icon,
          rLabel: r.label,
          whenRIdLibrary: r.id === "library" && { booksLength: books.length },
        })),
      railAccountOnClick: () => go("account"),
      railAccountAriaCurrent: page === "account" ? "page" : undefined,
      avatarText: a.name.slice(0, 1).toUpperCase(),
      aName: a.name,
      calendarDays: CalendarDays,
      dateLineText: now.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }),
      searchTriggerOnClick: () => open({ kind: "search" }),
      search: Search,
      primaryScanButtonOnClick: () => open({ kind: "scan" }),
      scanLine: ScanLine,
      animatePresence: AnimatePresence,
      motionDiv: motion.div,
      page,
      pageInitial: { opacity: 0, y: 12 },
      pageAnimate: { opacity: 1, y: 0 },
      pageExit: { opacity: 0, y: -6 },
      pageTransition: { duration: prefs.motion ? 0.18 : 0 },
      activeLabel: active.label,
      whenPageRoom: page === "room" && {
        weekNumberText: now.toLocaleDateString("en", { month: "short", year: "numeric" }),
      },
      whenPageLibrary: page === "library" && {
        quietForYouLinkOnClick: () => open({ kind: "discover", view: {} }),
      },
      whenPageNotebookBooksLength0: page === "notebook" && books.length > 0 && { newNote, plus: Plus },
      whenPageActivity: page === "activity" && {
        secondaryOnClick: () => open({ kind: "log", day: dateKey() }),
        plus: Plus,
      },
      whenPageRoom2: page === "room" && {
        desk: Desk,
        l,
        now,
        prefs,
        book,
        deskScan: () => open({ kind: "scan" }),
        deskBrowse: () => open({ kind: "search" }),
        deskLog: ((day, isbn) => open({ kind: "log", day, isbn })) satisfies NonNullable<
          React.ComponentProps<typeof Desk>["log"]
        >,
        showShelf,
        deskQuickLog: ((id) => log(dateKey(), id, false)) satisfies NonNullable<
          React.ComponentProps<typeof Desk>["quickLog"]
        >,
        deskSelected: deskChoice.reader === identity ? deskChoice.isbn : "",
        deskChoose: () => open({ kind: "pick", purpose: "desk" }),
        deskUpdatePage: ((b) => open({ kind: "bookmark", book: b })) satisfies NonNullable<
          React.ComponentProps<typeof Desk>["updatePage"]
        >,
        acquire,
      },
      whenPageLibrary2: page === "library" && {
        whenBooksLength0: books.length > 0 && {
          search: Search,
          shelfQuery,
          searchYourLibraryOnChange: ((e) => setShelfQuery(e.target.value)) satisfies NonNullable<
            React.ComponentProps<"input">["onChange"]
          >,
        },
        rowsFilters: filters.map((f) => ({
          f,
          buttonAriaPressed: f === filter,
          buttonOnClick: () => {
            F(f);
            if (f === "Wishlist") guide.send(GuideEvent.Wishlist);
          },
          whenFFilter: f === filter && { motionI: motion.i, spring },
        })),
        shelfOrder: ShelfOrder,
        sort,
        shelfOrderWishlist: filter === "Wishlist",
        sort2: Sort,
        ifMatchesLength: matches.length
          ? [
              true,
              {
                rowsMatches: matches.map((b) => ({
                  bIsbn: b.isbn,
                  bookCard: BookCard,
                  b,
                  bookCardOpen: () => book(b),
                  whenFilterWishlist: filter === "Wishlist" && {
                    acquireBookDisabled: !!acquiring,
                    acquireBookAriaLabel: "Mark " + b.title + " as owned",
                    acquireBookOnClick: () => addFromWishlist(b),
                    check: Check,
                    acquireBookText: acquiring === b.isbn ? "Moving…" : "Mark as owned",
                  },
                })),
              },
            ]
          : [
              false,
              {
                empty: Empty,
                libraryBig: LibraryBig,
                emptyHeading: shelfTerm
                  ? "No matching books"
                  : books.length
                    ? "This shelf is empty"
                    : "Add a book to your shelf",
                ifShelfTerm: shelfTerm
                  ? [true, { quietOnClick: () => setShelfQuery("") }]
                  : [
                      false,
                      {
                        emptyText: books.length
                          ? "Choose another filter or add a book."
                          : "Scan its ISBN or find it in the catalog.",
                      },
                    ],
                secondaryOnClick: () => open({ kind: "search" }),
                search: Search,
              },
            ],
      },
      whenPageActivity2: page === "activity" && {
        activity: Activity,
        l,
        now,
        activityLog: ((day) => open({ kind: "log", day })) satisfies NonNullable<
          React.ComponentProps<typeof Activity>["log"]
        >,
      },
      whenPageNotebookNotesLength0: page === "notebook" &&
        notes.length > 0 && {
          search: Search,
          noteQuery,
          searchNotebookOnChange: ((e) => setNoteQuery(e.target.value)) satisfies NonNullable<
            React.ComponentProps<"input">["onChange"]
          >,
        },
      whenPageNotebook: page === "notebook" && {
        ifNoteMatchesLength: noteMatches.length
          ? [
              true,
              {
                rowsNoteMatches: noteMatches.map((n) => {
                  const b = bookIndex.get(n.isbn);
                  return {
                    whenB: b && {
                      nId: n.id,
                      notebookNotePanelOnClick: () => book(b, true, n.id),
                      bookOpen: BookOpen,
                      bTitle: b.title,
                      whenNPhoto: n.photo && { nPhoto: n.photo },
                      whenNText: n.text && { nText: n.text },
                      whenNPage: n.page && { nPage: n.page },
                      timeText: new Date(n.created).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      }),
                    },
                  };
                }),
              },
            ]
          : [
              false,
              {
                empty: Empty,
                notebookPen: NotebookPen,
                emptyHeading: noteTerm ? "No matching notes" : "Your reading notes",
                ifNoteTerm: noteTerm
                  ? [true, { quietOnClick: () => setNoteQuery("") }]
                  : [
                      false,
                      {
                        emptyText: books.length
                          ? "Use New note to write a thought or capture a page."
                          : "Save a book to start its notebook.",
                      },
                    ],
                secondaryOnClick: () => showShelf("All books"),
              },
            ],
      },
      whenPageAccount: page === "account" && {
        accountPage: AccountPage,
        deleteIntent,
        accountPageConsumeDelete: () => {
          sessionStorage.removeItem("7codex.deleteIntent");
          setDeleteIntent(false);
          if (location.search.includes("manage=delete")) history.replaceState(null, "", "/#account");
        },
        a,
        readerChange: reader.change,
        readerRefresh: reader.refresh,
        readerSyncing: reader.syncing,
        readerSyncError: reader.syncError,
        accountPageLogout: async () => {
          await reader.logout();
          P("room");
          history.replaceState(null, "", "/");
        },
        readerSetAccount: reader.setAccount,
        accountPageTour: () => {
          U(prefs);
          Replay(true);
        },
        replayGuide: () => guide.send(GuideEvent.Replay),
        notify,
      },
      rowsRoutes: routes.map((r) => ({
        rId: r.id,
        rLabel: r.label,
        buttonAriaCurrent: page === r.id ? "page" : undefined,
        buttonOnClick: () => nav(r.id),
        whenPageRId: page === r.id && { motionI: motion.i, spring },
        rIcon: r.Icon,
        spanClassName: page === r.id ? "current" : "",
        rShort: r.short,
      })),
      whenModal: modal && {
        dialog: Dialog,
        close,
        modalKind: modal.kind,
        dialogWide: modal.kind === "book",
        dialogVariant:
          modal.kind === "log" ? "log-dialog" : modal.kind === "search" ? "find-dialog" : undefined,
        whenModalKindScan: modal.kind === "scan" && {
          scanner: Scanner,
          books,
          modalInitialIsbn: modal.initialIsbn,
          scannerOnBook: ((b) =>
            book(b, false, undefined, modal.fromSearch ? "search" : undefined, true)) satisfies NonNullable<
            React.ComponentProps<typeof Scanner>["onBook"]
          >,
          close,
        },
        whenModalKindBookModalFrom: modal.kind === "book" &&
          modal.from && {
            close,
            backResultsText: modal.from === "discover" ? "Back to For you" : "Search results",
          },
        whenModalKindDiscover: modal.kind === "discover" && {
          discover: Discover,
          l,
          taste,
          searchCache,
          modalView: modal.view,
          discoverOpen: ((b) => book(b, false, undefined, "discover")) satisfies NonNullable<
            React.ComponentProps<typeof Discover>["open"]
          >,
          wishlistPick,
        },
        whenModalKindBook: modal.kind === "book" && {
          bookForm: BookForm,
          modalBookIsbn: modal.book.isbn,
          bookFormMatch: modal.scanned || modal.from === "discover" ? tasteMatch(modal.book, taste) : null,
          modalBook: modal.book,
          bookFormEntry: books.find((b) => b.isbn === modal.book.isbn),
          bookFormNotes: notes.filter((n) => n.isbn === modal.book.isbn),
          bookFormInitialNotes: !!modal.notes,
          modalNoteId: modal.noteId,
          drafts,
          bookFormSave: ((entry) =>
            saveEntry(entry, "Saved to your shelf", modal.original)) satisfies NonNullable<
            React.ComponentProps<typeof BookForm>["save"]
          >,
          saveNote,
          removeNote,
          bookFormRemove: () => removeEntry(modal.book),
        },
        whenModalKindLog: modal.kind === "log" && {
          logBook: LogBook,
          modalDay: modal.day,
          modalIsbn: modal.isbn,
          l,
          logBookChoosing: !!modal.choosing,
          logBookChoose: ((choosing) =>
            choosing ? sheets.push({ ...modal, choosing: true }) : close()) satisfies NonNullable<
            React.ComponentProps<typeof LogBook>["choose"]
          >,
          logBookScan: () => open({ kind: "scan" }),
          logBookCommit: ((id, remove) => log(modal.day, id, remove)) satisfies NonNullable<
            React.ComponentProps<typeof LogBook>["commit"]
          >,
        },
        whenModalKindSearch: modal.kind === "search" && {
          findBooks: FindBooks,
          books,
          search,
          q: Q,
          searchCache,
          searchViewCurrent: searchView.current,
          findBooksPick: ((b) => book(b, false, undefined, "search")) satisfies NonNullable<
            React.ComponentProps<typeof FindBooks>["pick"]
          >,
          findBooksScan: ((initialIsbn) =>
            open({ kind: "scan", initialIsbn, fromSearch: true })) satisfies NonNullable<
            React.ComponentProps<typeof FindBooks>["scan"]
          >,
        },
        whenModalKindBookmark: modal.kind === "bookmark" && {
          bookmarkEditor: BookmarkEditor,
          modalBook: modal.book,
          bookmarkEditorSave: ((progress) =>
            saveEntry(
              { ...modal.book, ...progress },
              progress.status === "Finished" ? "Book finished" : "Bookmark saved",
              modal.book,
            )) satisfies NonNullable<React.ComponentProps<typeof BookmarkEditor>["save"]>,
        },
        whenModalKindPick: modal.kind === "pick" && {
          bookPicker: BookPicker,
          bookPickerHeading: modal.purpose === "desk" ? "Switch book" : "Choose a book for your note",
          bookPickerBooks:
            modal.purpose === "desk"
              ? readingQueue(l)
              : [
                  ...readingQueue(l),
                  ...books.filter((b) => b.status === "Finished" || (!b.owned && b.status === "Unread")),
                ],
          bookPickerPick: ((b) => {
            if (modal.purpose === "desk") {
              chooseDesk({ reader: identity, isbn: b.isbn });
              close();
            } else book(b, true);
          }) satisfies NonNullable<React.ComponentProps<typeof BookPicker>["pick"]>,
        },
      },
    }),
  );
}
