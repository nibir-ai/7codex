import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { BookCheck, Bookmark, Check, ChevronDown, Repeat, ScanLine, X } from "lucide-react";
import { Cover, hue } from "./UI";
import { duplicateCheck, duplicateMessage, type DuplicateHit } from "./scanQueue";
import type { Book, Entry } from "./types";

/** The shop decision sheet: verdict banner, then exactly two actions.
 *  Everything else lives behind "More details". Shown both for fresh scans
 *  (entry undefined → save as new) and existing shelf books. */
export function DecisionSheet({
  book,
  entry,
  shelf,
  match,
  quickSave,
  scanAgain,
  onClose,
  children,
  autoExpand = false,
}: {
  book: Book;
  entry?: Entry;
  shelf: Entry[];
  match: { percent: number; count: number; reason: string } | null;
  quickSave: (entry: Entry) => Promise<void>;
  scanAgain: () => void;
  onClose: () => void;
  children?: ReactNode | ((intent: "own" | "want") => ReactNode);
  autoExpand?: boolean;
}) {
  const [more, setMore] = useState(autoExpand);
  const [busy, setBusy] = useState("");
  const [expanded, setExpanded] = useState(false);
  const verdict: DuplicateHit = entry
    ? (entry.lentTo
        ? { kind: "lent", isbn: entry.isbn, title: entry.title, to: entry.lentTo }
        : entry.owned
          ? { kind: "owned", isbn: entry.isbn, title: entry.title }
          : entry.want
            ? { kind: "wishlist", isbn: entry.isbn, title: entry.title }
            : { kind: "edition", isbn: entry.isbn, title: entry.title })
    : duplicateCheck(book, shelf);
  const clear = verdict?.kind === "clear";
  const ownedSide = !!entry?.owned || verdict?.kind === "owned" || verdict?.kind === "edition" || verdict?.kind === "lent";
  const [choice, setChoice] = useState<"own" | "want">(ownedSide ? "own" : "want");
  const summary = book.summary || "";
  const shortSummary = summary.length > 220 ? summary.slice(0, 217).trimEnd() + "…" : summary;

  async function save() {
    if (busy) return;
    setBusy(choice);
    try {
      const now = Date.now();
      await quickSave({
        ...book,
        owned: choice === "own",
        want: choice === "want",
        priority: choice === "want" ? (entry?.priority || 3) : 0,
        status: entry?.status ?? "Unread",
        reason: entry?.reason,
        rating: entry?.rating,
        tags: entry?.tags,
        location: entry?.location,
        currentPage: entry?.currentPage,
        totalPages: entry?.totalPages ?? book.totalPages,
        lastReadAt: entry?.lastReadAt,
        borrowedFrom: entry?.borrowedFrom,
        borrowedAt: entry?.borrowedAt,
        lentTo: entry?.lentTo,
        lentAt: entry?.lentAt,
        dueBackAt: entry?.dueBackAt,
        added: entry?.added ?? now,
      });
    } catch {
      setBusy("");
    }
  }

  return (
    <div className="decision-sheet">
      <div className="detail-head">
        <div className={"detail-cover " + hue(book)}><Cover book={book} /></div>
        <div>
          <span className="eyebrow">{book.genre || "Book details"}</span>
          <h2 id="dialog-title">{book.title}</h2>
          <p>{book.author || "Author unavailable"}</p>
          <small>ISBN {book.isbn}</small>
        </div>
      </div>

      {verdict && (
        <motion.div
          className={"verdict-banner " + verdict.kind}
          role="status"
          initial={{ opacity: 0, y: 10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 340, damping: 26 }}
        >
          <span className="verdict-icon" aria-hidden="true">
            {verdict.kind === "owned" ? <Check size={20} />
              : verdict.kind === "lent" ? <Repeat size={20} />
              : verdict.kind === "wishlist" ? <Bookmark size={20} />
              : verdict.kind === "edition" ? <BookCheck size={20} />
              : <ScanLine size={20} />}
          </span>
          <span>
            <strong>{duplicateMessage(verdict)}</strong>
            {match && match.percent >= 60 && (
              <small>{match.reason} · {match.percent}% taste match based on {match.count} books</small>
            )}
            {match && match.percent < 60 && <small>{match.reason}</small>}
          </span>
        </motion.div>
      )}

      {summary && (
        <div className="decision-summary">
          <p>{expanded ? summary : shortSummary}</p>
          {summary.length > 220 && (
            <button className="quiet" onClick={() => setExpanded((v) => !v)}>
              {expanded ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}

      <div className="decision-actions" role="group" aria-label="Save this book">
        <button
          className={"decision-btn own" + (choice === "own" ? " selected" : "")}
          aria-pressed={choice === "own"}
          disabled={!!busy}
          onClick={() => setChoice("own")}
        >
          <BookCheck size={20} />
          <span><b>I own it</b><small>{entry?.owned ? "Already on your shelf" : "Add to owned shelf"}</small></span>
          {choice === "own" && <Check size={18} className="decision-check" />}
        </button>
        <button
          className={"decision-btn want" + (choice === "want" ? " selected" : "")}
          aria-pressed={choice === "want"}
          disabled={!!busy}
          onClick={() => setChoice("want")}
        >
          <Bookmark size={20} />
          <span><b>Want to buy</b><small>{entry?.want ? "Already wishlisted" : "Save for later"}</small></span>
          {choice === "want" && <Check size={18} className="decision-check" />}
        </button>
      </div>

      <motion.button
        className="primary full decision-save"
        disabled={!!busy || (!entry && !verdict)}
        onClick={() => void save()}
        whileTap={{ scale: 0.98 }}
      >
        {busy ? "Saving…" : entry ? (choice === "own" ? "Save as owned" : "Save changes") : choice === "own" ? "Add to my shelf" : "Add to wishlist"}
      </motion.button>

      <div className="decision-row">
        <button className="quiet" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          More details <ChevronDown size={15} className={more ? "flip" : ""} />
        </button>
        <button className="quiet" onClick={scanAgain}><ScanLine size={15} /> Scan another</button>
        <button className="quiet" onClick={onClose}><X size={15} /> Close</button>
      </div>

      {more && <div className="decision-more">{typeof children === "function" ? (children as (i: "own" | "want") => ReactNode)(choice) : children}</div>}
    </div>
  );
}
