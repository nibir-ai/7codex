import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {X, BookOpen} from "lucide-react";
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
  const dragStart=useRef<number|null>(null);
  const exiting=useRef(false);
  function dismiss(){
    if(exiting.current)return;
    const dialog=ref.current;
    if(!dialog || matchMedia("(prefers-reduced-motion:reduce)").matches || document.documentElement.dataset.motion==="off"){onClose.current();return;}
    exiting.current=true;
    const effect=dialog.animate([{opacity:1,transform:getComputedStyle(dialog).transform},{opacity:0,transform:"translateY(18px) scale(.985)"}],{duration:145,easing:"ease-in"});
    effect.onfinish=()=>{exiting.current=false;onClose.current()};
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
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      className={[wide ? "wide" : "",variant].filter(Boolean).join(" ")}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const b = ref.current!.getBoundingClientRect();
          if (
            e.clientX < b.left ||
            e.clientX > b.right ||
            e.clientY < b.top ||
            e.clientY > b.bottom
          )
            dismiss();
        }
      }}
    >
      <div className="sheet-grip" aria-hidden="true" onPointerDown={e=>{dragStart.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(dragStart.current!==null&&ref.current)ref.current.style.transform="translateY("+Math.max(0,e.clientY-dragStart.current)+"px)"}} onPointerUp={e=>{const distance=e.clientY-(dragStart.current??e.clientY);dragStart.current=null;if(distance>60)dismiss();if(ref.current)ref.current.style.transform=""}} onPointerCancel={()=>{dragStart.current=null;if(ref.current)ref.current.style.transform=""}}><i/></div>
      <button
        className="close icon-button"
        aria-label="Close dialog"
        onClick={dismiss}
      >
        <X size={19} />
      </button>
      {children}
    </dialog>
  );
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
  const [failed,setFailed]=useState("");
  return book.cover && failed!==book.cover ? (
    <img className="cover" src={book.cover} alt="" loading={lazy ? "lazy" : "eager"} draggable="false" onError={()=>setFailed(book.cover||"")} />
  ) : (
    <div className={"cover letterpress " + hue(book)}>
      <BookOpen />
      <b>{book.title}</b>
      <small>{book.author}</small>
    </div>
  );
}
export function BookCard({
  book,
  open,
  entry,
}: {
  book: Book;
  open: () => void;
  entry?: Entry;
}) {
  return (
    <button
      className="book-card"
      onClick={(event) => {
        const cover = event.currentTarget.querySelector<HTMLElement>(".cover");
        if (
          !cover ||
          !document.startViewTransition || document.documentElement.dataset.motion==="off" ||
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
          destination = document.querySelector<HTMLElement>(
            "dialog .detail-cover .cover",
          );
          if (destination)
            destination.style.viewTransitionName = "selected-book";
        });
        void transition.finished.finally(() => {
          cover.style.viewTransitionName = "";
          if (destination) destination.style.viewTransitionName = "";
        });
      }}
      aria-label={"Open " + book.title}
    >
      <div className={"cover-stage " + hue(book)}>
        <Cover book={book} />
      </div>
      <div className="book-caption">
        <span className="genre">
          {entry ? shelfLabel(entry) : book.genre || "Book"}
        </span>
        <h3>{book.title}</h3>
        <p>{book.author}</p>
      </div>
    </button>
  );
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
  return (
    <div className="empty">
      <span>{icon}</span>
      <h3>{heading}</h3>
      <div className="empty-body">{children}</div>
    </div>
  );
}
