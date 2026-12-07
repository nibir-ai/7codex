import { renderScreen } from "./screenHost";
import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, Flame, LibraryBig, ScanLine, Search, Target } from "lucide-react";
import { dateKey, daysBack, haptic, message, type Entry, type Library, type Preferences } from "./types";
import { Dial, colors } from "./Identity";
import { streak } from "./core";
import { Cover } from "./UI";
import { Bookmark, BookCheck, NotebookPen } from "lucide-react";
import { byPriority, readingQueue } from "./shelf";
const dayText = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Date(key + "T12:00:00").toLocaleDateString(undefined, options);
function dayOffset(day: Date, offset: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset, 12);
}
export function WeekCard({
  library,
  now,
  prefs,
  log,
}: {
  library: Library;
  now: Date;
  prefs: Preferences;
  log: (key: string) => void;
}) {
  const [offset, O] = useState(0),
    monday = dayOffset(now, -((now.getDay() + 6) % 7) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => dayOffset(monday, i)),
    today = dateKey(now);
  const count = days.filter((d) => library.activity[dateKey(d)]?.length).length;
  return renderScreen("reading_week_card", {
    target: Target,
    roundSmallOnClick: () => O((v) => v - 1),
    roundSmallDisabled: offset === 0,
    roundSmallOnClick2: () => O((v) => v + 1),
    motionB: motion.b,
    motionBKey: count + ":" + offset,
    motionBInitial: { y: 6 },
    motionBAnimate: { y: 0 },
    count,
    prefsGoal: prefs.goal,
    dial: Dial,
    dialAccent: colors[prefs.accent],
    dialReduce: !prefs.motion,
    offset,
    rowsDays: days.map((d, i) => {
      const day = dateKey(d),
        done = !!library.activity[day]?.length;
      return {
        day,
        buttonDisabled: day > today,
        buttonAriaLabel: day + (done ? " · reading logged" : " · log reading"),
        buttonClassName: (done ? "done " : "") + (day === today ? "today" : ""),
        buttonOnClick: () => log(day),
        spanText: d.toLocaleDateString("en", { weekday: "narrow" }),
        ifDone: done ? [true, { check: Check }] : [false, { iText: d.getDate() }],
      };
    }),
    flame: Flame,
    strongText: streak(library.activity, today),
    spanText: monday.toLocaleDateString("en", { month: "short", day: "numeric" }),
    spanText2:
      days[6].getMonth() === monday.getMonth()
        ? days[6].getDate()
        : days[6].toLocaleDateString("en", { month: "short", day: "numeric" }),
  });
}
function ScanGlyph() {
  return renderScreen("reading_scan_glyph", { scanLine: ScanLine });
}
type DeskProps = {
  library: Library;
  now: Date;
  prefs: Preferences;
  selected: string;
  open: (book: Entry, notes?: boolean) => void;
  scan: () => void;
  browse: () => void;
  log: (day: string, isbn?: string) => void;
  shelf: (filter: string) => void;
  quickLog: (isbn: string) => Promise<void>;
  acquire: (book: Entry) => Promise<void>;
  updatePage: (book: Entry) => void;
  choose: () => void;
};
export function Desk({
  library,
  now,
  prefs,
  selected,
  open,
  scan,
  browse,
  log,
  shelf,
  quickLog,
  acquire,
  updatePage,
  choose,
}: DeskProps) {
  const queue = readingQueue(library);
  const active = queue.find((book) => book.isbn === selected) ?? queue[0];
  const wish = library.books.filter((book) => !book.owned && book.want).sort(byPriority)[0];
  const finished = library.books.find((book) => book.status === "Finished");
  const featured = active ?? wish ?? finished ?? library.books[0];
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const logged = !!active && library.activity[dateKey(now)]?.includes(active.isbn);
  async function action(commit: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await commit();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  const context = active
    ? active.status === "Reading"
      ? "Currently reading"
      : "Up next"
    : wish
      ? "First on your wishlist"
      : finished
        ? "Finished reading"
        : featured
          ? "Saved for later"
          : "Build your shelf";
  return renderScreen("reading_desk", {
    sectionClassName: "current-card panel " + (featured ? "has-book" : "first-book"),
    ifFeatured: featured
      ? [true, { spotCoverOpenCoverOnClick: () => open(featured), cover: Cover, featured }]
      : [false, { scanGlyph: ScanGlyph }],
    context,
    whenQueueLength1: queue.length > 1 && { choose },
    ifFeatured2: featured
      ? [true, { titleButtonOnClick: () => open(featured), featuredTitle: featured.title }]
      : [false, {}],
    pText: featured?.author ?? "Point your camera at the ISBN on the back cover.",
    whenActiveWishReason: !active && wish?.reason && { wishReason: wish.reason },
    whenActiveCurrentPage: !!active?.currentPage && {
      activeCurrentPage: active.currentPage,
      spanText: active.totalPages ? " of " + active.totalPages : "",
      whenActiveTotalPages: !!active.totalPages && {
        activeTotalPages: active.totalPages,
        activeCurrentPage: active.currentPage,
      },
    },
    whenError: error && { error },
    ifActive: active
      ? [
          true,
          {
            primaryOnClick: () => updatePage(active),
            bookmark: Bookmark,
            saving,
            textButtonOnClick: () =>
              logged ? log(dateKey(now), active.isbn) : void action(() => quickLog(active.isbn)),
            check: Check,
            textButtonText: logged ? "Logged today" : "Log reading",
          },
        ]
      : [
          false,
          {
            ifWish: wish
              ? [
                  true,
                  {
                    saving,
                    primaryOnClick: () => void action(() => acquire(wish)),
                    bookCheck: BookCheck,
                    textButtonOnClick: () => shelf("Wishlist"),
                  },
                ]
              : [
                  false,
                  {
                    ifFinished: finished
                      ? [
                          true,
                          { primaryOnClick: () => open(finished, true), notebookPen: NotebookPen, browse },
                        ]
                      : [
                          false,
                          {
                            scan,
                            scanLine: ScanLine,
                            primaryText: featured ? "Scan another book" : "Scan a book",
                            browse,
                          },
                        ],
                  },
                ],
          },
        ],
    weekCard: WeekCard,
    library,
    now,
    prefs,
    log,
    quietOnClick: () => shelf("All books"),
    rowsOwnedWishlistFinishedAsConst: (["Owned", "Wishlist", "Finished"] as const).map((name, i) => {
      const books = library.books.filter((book) =>
        name === "Owned"
          ? book.owned
          : name === "Wishlist"
            ? !book.owned && book.want
            : book.status === "Finished",
      );
      return {
        name,
        buttonClassName: "shelf-stack shelf-" + i,
        buttonOnClick: () => shelf(name),
        rows01234: [0, 1, 2, 3, 4].map((n) => ({
          n,
          iStyle: {
            "--i": n,
            backgroundImage: books[n]?.cover ? 'url("' + books[n].cover + '")' : undefined,
          } as CSSProperties,
        })),
        booksLength: books.length,
        smallText: books.length === 1 ? "book" : "books",
      };
    }),
  });
}
export function Activity({ library, now, log }: { library: Library; now: Date; log: (d: string) => void }) {
  const [month, M] = useState(0);
  const pivot = new Date(now.getFullYear(), now.getMonth() + month, 1, 12),
    start = dayOffset(pivot, -((pivot.getDay() + 6) % 7)),
    today = dateKey(now);
  const cells = Array.from({ length: 42 }, (_, i) => dayOffset(start, i)),
    history = Object.keys(library.activity)
      .filter((d) => library.activity[d]?.length)
      .sort()
      .reverse();
  return renderScreen("reading_activity", {
    rowsStreakLibraryActivityTodayCurrentStreak: [
      [streak(library.activity, today), "Current streak"],
      [streak(library.activity, today, true), "Longest streak"],
      [history.length, "Reading days"],
    ].map(([v, k]) => ({ k, v })),
    h2Text: pivot.toLocaleDateString("en", { month: "long", year: "numeric" }),
    roundSmallOnClick: () => M(month - 1),
    roundSmallDisabled: !month,
    roundSmallOnClick2: () => M(month + 1),
    month,
    rowsMTWTFS: ["M", "T", "W", "T", "F", "S", "S"].map((s, i) => ({ i, s })),
    rowsCells: cells.map((d, i) => {
      const day = dateKey(d);
      return {
        buttonClassName: (library.activity[day]?.length ? "filled " : "") + (day === today ? "today" : ""),
        day,
        buttonStyle: { "--order": i } as CSSProperties,
        buttonDisabled: d.getMonth() !== pivot.getMonth() || day > today,
        buttonOnClick: () => log(day),
        buttonText: d.getMonth() === pivot.getMonth() ? d.getDate() : "",
      };
    }),
    ifHistoryLength: history.length
      ? [
          true,
          {
            rowsHistorySlice015: history.slice(0, 15).map((d) => ({
              d,
              buttonOnClick: () => log(d),
              bText: dayText(d, { month: "short", day: "numeric", year: "numeric" }),
              smallText: library.activity[d]
                .map((id) => library.books.find((b) => b.isbn === id)?.title)
                .filter(Boolean)
                .join(" · "),
            })),
          },
        ]
      : [false, {}],
  });
}
