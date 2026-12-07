import { renderScreen } from "./screenHost";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bookmark, CalendarDays, Check, Minus, ScanLine, Search } from "lucide-react";
import { BookPicker } from "./FindBooks";
import { Cover, hue } from "./UI";
import { message, type Entry, type Library } from "./types";

type CarouselProps = {
  books: Entry[];
  selected: Entry;
  logged: string[];
  select: (id: string) => void;
  find: () => void;
};

function BookCarousel({ books, selected, logged, select, find }: CarouselProps) {
  const lane = useRef<HTMLDivElement>(null),
    stride = useRef(0);
  const programmatic = useRef<number | null>(null),
    frame = useRef(0);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const current = useRef({ books, selected, select });
  current.current = { books, selected, select };
  const order = books.map((book) => book.isbn).join(",");
  const index = books.findIndex((book) => book.isbn === selected.isbn);
  const multiple = books.length > 1;

  useLayoutEffect(() => {
    const el = lane.current!;
    const align = () => {
      const first = el.firstElementChild;
      if (!first) return;
      stride.current =
        parseFloat(getComputedStyle(first).width) + (parseFloat(getComputedStyle(el).columnGap) || 0);
      const { books, selected } = current.current;
      const index = Math.max(
        0,
        books.findIndex((book) => book.isbn === selected.isbn),
      );
      programmatic.current = null;
      el.scrollLeft = index * stride.current;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [order]);

  function go(position: number, smooth = true) {
    const next = Math.max(0, Math.min(books.length - 1, position));
    programmatic.current = next;
    select(books[next].isbn);
    const animate =
      smooth &&
      document.documentElement.dataset.motion !== "off" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    lane.current?.scrollTo({ left: stride.current * next, behavior: animate ? "smooth" : "instant" });
  }
  function syncPosition() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = lane.current,
        size = stride.current;
      if (!el || !size || drag.current?.moved) return;
      const { books, selected, select } = current.current;
      const next = Math.max(0, Math.min(books.length - 1, Math.round(el.scrollLeft / size)));
      if (programmatic.current !== null) {
        if (Math.abs(el.scrollLeft - size * programmatic.current) < 2) programmatic.current = null;
        else return;
      }
      if (books[next].isbn !== selected.isbn) select(books[next].isbn);
    });
  }
  return renderScreen("log_book_book_carousel", {
    whenMultiple: multiple && { find, search: Search, booksLength: books.length },
    bookSelectionClassName: "log-lane" + (multiple ? "" : " solo"),
    lane,
    bookSelectionAriaRoledescription: multiple ? "carousel" : undefined,
    bookSelectionTabIndex: multiple ? 0 : undefined,
    syncPosition,
    bookSelectionOnWheel: () => {
      programmatic.current = null;
    },
    bookSelectionOnKeyDown: ((e) => {
      if (!multiple) return;
      const position = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: books.length - 1 }[e.key];
      if (position !== undefined) {
        e.preventDefault();
        go(position);
      }
    }) satisfies NonNullable<React.ComponentProps<"div">["onKeyDown"]>,
    bookSelectionOnPointerDown: ((e) => {
      programmatic.current = null;
      if (multiple && e.pointerType === "mouse" && e.button === 0)
        drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerDown"]>,
    bookSelectionOnPointerMove: ((e) => {
      const pointer = drag.current;
      if (!pointer || e.pointerType !== "mouse" || e.buttons !== 1) return;
      const delta = pointer.x - e.clientX;
      if (!pointer.moved && Math.abs(delta) < 5) return;
      if (!pointer.moved) {
        pointer.moved = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.classList.add("dragging");
      }
      e.currentTarget.scrollLeft = pointer.left + delta;
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerMove"]>,
    bookSelectionOnPointerUp: ((e) => {
      const pointer = drag.current;
      drag.current = null;
      if (!pointer?.moved) return;
      const el = e.currentTarget,
        delta = pointer.x - e.clientX,
        from = Math.round(pointer.left / stride.current);
      el.classList.remove("dragging");
      const distance = Math.round(delta / stride.current) || (Math.abs(delta) > 32 ? Math.sign(delta) : 0);
      go(from + distance);
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerUp"]>,
    bookSelectionOnPointerCancel: ((e) => {
      if (drag.current?.moved) {
        e.currentTarget.classList.remove("dragging");
        syncPosition();
      }
      drag.current = null;
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerCancel"]>,
    rowsBooks: books.map((book, i) => ({
      bookIsbn: book.isbn,
      articleClassName: "log-card " + hue(book),
      articleAriaHidden: i !== index,
      articleAriaRoledescription: multiple ? "slide" : undefined,
      bookTitle: book.title,
      whenMultipleMathAbsIIndex3: (!multiple || Math.abs(i - index) <= 3) && {
        cover: Cover,
        book,
        coverLazy: multiple && i !== index,
        bookTitle: book.title,
        bookAuthor: book.author,
        ifLoggedIncludesBookIsbn: logged.includes(book.isbn)
          ? [true, { check: Check }]
          : [
              false,
              {
                ifBookCurrentPage: book.currentPage
                  ? [
                      true,
                      {
                        bookmark: Bookmark,
                        bookCurrentPage: book.currentPage,
                        fragmentText: book.totalPages ? " of " + book.totalPages : "",
                      },
                    ]
                  : [false, { bookStatus: book.status }],
              },
            ],
      },
    })),
    whenMultiple2: multiple && {
      logPositionText: index + 1,
      booksLength: books.length,
      selectedTitle: selected.title,
    },
  });
}

export function LogBook({
  day,
  preselected,
  library,
  commit,
  scan,
  choosing,
  choose,
}: {
  day: string;
  preselected?: string;
  library: Library;
  commit: (id: string, remove: boolean) => Promise<void>;
  scan: () => void;
  choosing: boolean;
  choose: (visible: boolean) => void;
}) {
  const books = useMemo(
    () =>
      [...library.books].sort(
        (a, b) =>
          Number(b.status === "Reading") - Number(a.status === "Reading") ||
          Number(b.owned) - Number(a.owned) ||
          a.title.localeCompare(b.title),
      ),
    [library.books],
  );
  const logged = library.activity[day] ?? [];
  const [id, setId] = useState(
    () => preselected || books.find((book) => !logged.includes(book.isbn))?.isbn || books[0]?.isbn || "",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const selected = books.find((book) => book.isbn === id) ?? books[0],
    done = selected && logged.includes(selected.isbn);
  if (choosing)
    return renderScreen("log_book_picker", {
      logFinderOnKeyDown: ((e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          choose(false);
        }
      }) satisfies NonNullable<React.ComponentProps<"div">["onKeyDown"]>,
      quietOnClick: () => choose(false),
      bookPicker: BookPicker,
      books,
      bookPickerPick: ((book) => {
        setId(book.isbn);
        choose(false);
      }) satisfies NonNullable<React.ComponentProps<typeof BookPicker>["pick"]>,
    });
  return renderScreen("reading_log_sheet", {
    calendarDays: CalendarDays,
    day,
    timeText: new Date(day + "T12:00:00").toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
    ifSelected: selected
      ? [
          true,
          {
            bookCarousel: BookCarousel,
            books,
            selected,
            logged,
            setId,
            bookCarouselFind: () => choose(true),
            whenError: error && { error },
            buttonClassName: (done ? "secondary" : "primary") + " full log-submit",
            busy,
            buttonOnClick: async () => {
              if (busy) return;
              setBusy(true);
              setError("");
              try {
                await commit(selected.isbn, done);
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            },
            ifDone: done ? [true, { minus: Minus }] : [false, { check: Check }],
            buttonText: busy ? "Saving…" : done ? "Remove reading log" : "Log reading",
          },
        ]
      : [false, { scan, scanLine: ScanLine }],
  });
}
