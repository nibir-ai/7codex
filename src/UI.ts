import { renderScreen } from "./screenHost";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { X, BookOpen } from "lucide-react";
import type { Book, Entry } from "./types";
import { shelfLabel } from "./shelf";
export function Dialog({
  children,
  close,
  wide = false,
  variant,
}: {
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  variant?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    onClose = useRef(close);
  onClose.current = close;
  const dragStart = useRef<number | null>(null);
  const exiting = useRef(false);
  function dismiss() {
    if (exiting.current) return;
    const dialog = ref.current;
    if (
      !dialog ||
      matchMedia("(prefers-reduced-motion:reduce)").matches ||
      document.documentElement.dataset.motion === "off"
    ) {
      onClose.current();
      return;
    }
    exiting.current = true;
    const effect = dialog.animate(
      [
        { opacity: 1, transform: getComputedStyle(dialog).transform },
        { opacity: 0, transform: "translateY(18px) scale(.985)" },
      ],
      { duration: 145, easing: "ease-in" },
    );
    effect.onfinish = () => {
      exiting.current = false;
      onClose.current();
    };
  }
  useLayoutEffect(() => {
    const d = ref.current!,
      previous = document.activeElement as HTMLElement;
    d.showModal();
    document.body.classList.add("modal-open");
    return () => {
      d.close();
      document.body.classList.remove("modal-open");
      previous?.focus();
    };
  }, []);
  return renderScreen("ui_dialog", {
    ref,
    dialogClassName: [wide ? "wide" : "", variant].filter(Boolean).join(" "),
    dialogOnCancel: ((e) => {
      e.preventDefault();
      dismiss();
    }) satisfies NonNullable<React.ComponentProps<"dialog">["onCancel"]>,
    dialogOnClick: ((e) => {
      if (e.target === ref.current) {
        const b = ref.current!.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dismiss();
      }
    }) satisfies NonNullable<React.ComponentProps<"dialog">["onClick"]>,
    sheetGripOnPointerDown: ((e) => {
      dragStart.current = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerDown"]>,
    sheetGripOnPointerMove: ((e) => {
      if (dragStart.current !== null && ref.current)
        ref.current.style.transform = "translateY(" + Math.max(0, e.clientY - dragStart.current) + "px)";
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerMove"]>,
    sheetGripOnPointerUp: ((e) => {
      const distance = e.clientY - (dragStart.current ?? e.clientY);
      dragStart.current = null;
      if (distance > 60) dismiss();
      if (ref.current) ref.current.style.transform = "";
    }) satisfies NonNullable<React.ComponentProps<"div">["onPointerUp"]>,
    sheetGripOnPointerCancel: () => {
      dragStart.current = null;
      if (ref.current) ref.current.style.transform = "";
    },
    dismiss,
    x: X,
    children,
  });
}
export const hue = (book: Book) =>
  ["flax", "clay", "blue", "sage"][
    (
      {
        "9780593652886": 0,
        "9780375704024": 1,
        "9780525559474": 2,
        "9781571313560": 3,
      } as Record<string, number>
    )[book.isbn] ?? Number(book.isbn.slice(-2)) % 4
  ];
export function Cover({ book, lazy = false }: { book: Book; lazy?: boolean }) {
  const [failed, setFailed] = useState("");
  return book.cover && failed !== book.cover
    ? renderScreen("ui_cover", {
        bookCover: book.cover,
        coverLoading: lazy ? "lazy" : "eager",
        coverOnError: () => setFailed(book.cover || ""),
      })
    : renderScreen("ui_letterpress_cover", {
        divClassName: "cover letterpress " + hue(book),
        bookOpen: BookOpen,
        bookTitle: book.title,
        bookAuthor: book.author,
      });
}
export function BookCard({ book, open, entry }: { book: Book; open: () => void; entry?: Entry }) {
  return renderScreen("ui_book_card", {
    bookCardOnClick: ((event) => {
      const cover = event.currentTarget.querySelector<HTMLElement>(".cover");
      if (
        !cover ||
        !document.startViewTransition ||
        document.documentElement.dataset.motion === "off" ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        open();
        return;
      }
      cover.style.viewTransitionName = "selected-book";
      let destination: HTMLElement | null = null;
      const transition = document.startViewTransition(() => {
        cover.style.viewTransitionName = "";
        flushSync(open);
        destination = document.querySelector<HTMLElement>("dialog .detail-cover .cover");
        if (destination) destination.style.viewTransitionName = "selected-book";
      });
      void transition.finished.finally(() => {
        cover.style.viewTransitionName = "";
        if (destination) destination.style.viewTransitionName = "";
      });
    }) satisfies NonNullable<React.ComponentProps<"button">["onClick"]>,
    bookCardAriaLabel: "Open " + book.title,
    divClassName: "cover-stage " + hue(book),
    cover: Cover,
    book,
    genreText: entry ? shelfLabel(entry) : book.genre || "Book",
    bookTitle: book.title,
    bookAuthor: book.author,
  });
}
export function Empty({
  icon,
  heading,
  children,
}: {
  icon: ReactNode;
  heading: string;
  children: ReactNode;
}) {
  return renderScreen("ui_empty", { icon, heading, children });
}
