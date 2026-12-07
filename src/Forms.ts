import { renderScreen } from "./screenHost";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BookCheck,
  Bookmark,
  Camera,
  Check,
  ImagePlus,
  LibraryBig,
  LockKeyhole,
  NotebookPen,
  Pencil,
  Trash2,
  Save,
  Smile,
  X,
} from "lucide-react";
import { PageCapture, pageJpeg } from "./PageCapture";
import { Cover, hue } from "./UI";
import { bookmark } from "./shelf";
import { lookup } from "./catalog";
import { tasteColor } from "./recommendations";

import { type Book, type Entry, type Note, type Status, message } from "./types";

type BookProps = {
  book: Book;
  match: { percent: number; count: number; reason: string } | null;
  entry?: Entry;
  notes: Note[];
  initialNotes: boolean;
  noteId?: string;
  drafts: Map<string, NoteDraft>;
  remove: () => Promise<void>;
  save: (entry: Entry) => Promise<void>;
  addNote: (note: Note, original?: Note) => Promise<void>;
  removeNote: (note: Note) => Promise<void>;
};
export type NoteDraft = { text: string; photo: string; page: string };
export function BookForm({
  book,
  entry,
  match,
  notes,
  initialNotes,
  noteId,
  drafts,
  save,
  addNote,
  remove,
  removeNote,
}: BookProps) {
  const [tab, setTab] = useState(initialNotes && entry ? "notes" : "book"),
    [owned, setOwned] = useState(entry?.owned ?? true),
    [status, setStatus] = useState<Status>(entry?.status ?? "Unread");
  const [want, setWant] = useState(entry?.want ?? true),
    [priority, setPriority] = useState(entry?.priority || 3),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [confirmRemove, confirm] = useState(false);
  const [page, setPage] = useState(entry?.currentPage?.toString() ?? "");
  const [total, setTotal] = useState((entry?.totalPages ?? book.totalPages)?.toString() ?? "");
  const [reason, setReason] = useState(entry?.reason ?? "");
  const [reaction, setReaction] = useState<Entry["reaction"]>(entry?.reaction);
  const [metadata, setMetadata] = useState<Book>(book);
  const [looking, setLooking] = useState(false),
    [lookupMessage, setLookupMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function findSummary() {
    if (looking) return;
    if (!navigator.onLine) {
      setLookupMessage("Connect to look up this edition’s summary.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLooking(true);
    setLookupMessage("");
    try {
      const result = await lookup(book.isbn, controller.signal, true);
      if (controller.signal.aborted) return;
      if (result?.summary)
        setMetadata({ ...metadata, summary: result.summary, source: result.source ?? metadata.source });
      else setLookupMessage("The catalogs have no summary for this edition.");
    } catch {
      if (!controller.signal.aborted) setLookupMessage("The catalog couldn’t be reached. Try again.");
    } finally {
      if (!controller.signal.aborted) setLooking(false);
    }
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await save({
        ...entry,
        ...metadata,
        ...bookmark(page, total, status),
        reason: reason.trim() || undefined,
        reaction,
        reactionAt: reaction ? (reaction === entry?.reaction ? entry.reactionAt : Date.now()) : undefined,
        owned,
        want: !owned && want,
        priority: !owned && want ? priority : 0,
        added: entry?.added ?? Date.now(),
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return renderScreen("forms_book_form", {
    divClassName: "detail-cover " + hue(book),
    cover: Cover,
    book,
    eyebrowText: entry
      ? entry.owned
        ? "You own this book"
        : entry.want
          ? "On your wishlist"
          : "Saved · Unowned"
      : book.genre || "Book details",
    bookTitle: book.title,
    pText: book.author || "Author unavailable",
    bookIsbn: book.isbn,
    whenMatch: match && {
      bStyle: { color: tasteColor(match.percent) },
      matchPercent: match.percent,
      matchReason: match.reason,
      matchCount: match.count,
    },
    whenEntry: entry && {
      buttonAriaPressed: tab === "book",
      buttonOnClick: () => setTab("book"),
      libraryBig: LibraryBig,
      buttonAriaPressed2: tab === "notes",
      buttonOnClick2: () => setTab("notes"),
      notebookPen: NotebookPen,
      notesLength: notes.length,
    },
    ifTabBook:
      tab === "book"
        ? [
            true,
            {
              summaryText: metadata.summary || "No summary saved for this edition.",
              whenMetadataSummary: !metadata.summary && {
                looking,
                quietOnClick: () => void findSummary(),
                quietText: looking ? "Looking up summary…" : "Find a summary",
              },
              whenLookupMessage: lookupMessage && { lookupMessage },
              whenMetadataSource: metadata.source && { metadataSource: metadata.source },
              owned,
              buttonOnClick: () => setOwned(true),
              bookCheck: BookCheck,
              whenOwned: owned && { check: Check },
              buttonAriaPressed: !owned,
              buttonOnClick2: () => setOwned(false),
              bookmark: Bookmark,
              whenOwned2: !owned && { check: Check },
              whenOwned3: !owned && {
                rowsTrueFalse: [true, false].map((v) => ({
                  buttonKey: String(v),
                  buttonAriaPressed: v === want,
                  buttonOnClick: () => setWant(v),
                  buttonText: v ? "Yes, add to wishlist" : "No plans yet",
                })),
                whenWant: want && {
                  smallText: ["", "Low", "Casual", "Interested", "High", "Top priority"][priority],
                  priority,
                  inputOnChange: ((e) => setPriority(Number(e.target.value))) satisfies NonNullable<
                    React.ComponentProps<"input">["onChange"]
                  >,
                },
              },
              reactions: [
                { label: "Unrated", pressed: !reaction, choose: () => setReaction(undefined) },
                { label: "Liked it", pressed: reaction === "liked", choose: () => setReaction("liked") },
                {
                  label: "Not for me",
                  pressed: reaction === "disliked",
                  choose: () => setReaction("disliked"),
                },
              ],
              rowsUnreadReadingFinishedAsStatus: (["Unread", "Reading", "Finished"] as Status[]).map((s) => ({
                s,
                buttonAriaPressed: s === status,
                buttonOnClick: () => {
                  setStatus(s);
                  if (s === "Unread") setPage("");
                  if (s === "Finished" && total) setPage(total);
                },
              })),
              spanText: page ? "Page " + page + (total ? " / " + total : "") : "Add bookmark",
              inputMax: total || 99999,
              page,
              inputOnChange: ((e) => {
                setPage(e.target.value);
                if (Number(e.target.value) > 0) setStatus("Reading");
              }) satisfies NonNullable<React.ComponentProps<"input">["onChange"]>,
              total,
              inputOnChange2: ((e) => setTotal(e.target.value)) satisfies NonNullable<
                React.ComponentProps<"input">["onChange"]
              >,
              reasonFieldsKey: String(owned),
              reasonFieldsOpen: !owned || !!entry?.reason,
              reason,
              textareaOnChange: ((e) => setReason(e.target.value)) satisfies NonNullable<
                React.ComponentProps<"textarea">["onChange"]
              >,
              whenError: error && { error },
              busy,
              primaryFullOnClick: () => void submit(),
              save: Save,
              primaryFullText: busy ? "Saving…" : entry ? "Save changes" : "Add to my library",
              whenEntry: entry && {
                ifConfirmRemove: confirmRemove
                  ? [
                      true,
                      {
                        busy,
                        dangerOnClick: async () => {
                          setBusy(true);
                          try {
                            await remove();
                          } catch (e) {
                            setError(message(e));
                          } finally {
                            setBusy(false);
                          }
                        },
                        secondaryOnClick: () => confirm(false),
                      },
                    ]
                  : [false, { removeLinkOnClick: () => confirm(true) }],
              },
            },
          ]
        : [false, { noteForm: NoteForm, bookIsbn: book.isbn, notes, noteId, drafts, addNote, removeNote }],
  });
}
export function BookmarkEditor({
  book,
  save,
}: {
  book: Entry;
  save: (progress: ReturnType<typeof bookmark>) => Promise<void>;
}) {
  const [page, setPage] = useState(book.currentPage?.toString() ?? "");
  const [total, setTotal] = useState(book.totalPages?.toString() ?? "");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return renderScreen("forms_bookmark_editor", {
    bookmark: Bookmark,
    cover: Cover,
    book,
    bookTitle: book.title,
    bookAuthor: book.author,
    formOnSubmit: (async (e) => {
      e.preventDefault();
      if (busy || !page) return;
      setBusy(true);
      setError("");
      try {
        await save(bookmark(page, total, "Reading"));
      } catch (err) {
        setError(message(err));
      } finally {
        setBusy(false);
      }
    }) satisfies NonNullable<React.ComponentProps<"form">["onSubmit"]>,
    inputMax: total || 99999,
    page,
    inputOnFocus: ((e) => e.target.select()) satisfies NonNullable<React.ComponentProps<"input">["onFocus"]>,
    inputOnChange: ((e) => setPage(e.target.value)) satisfies NonNullable<
      React.ComponentProps<"input">["onChange"]
    >,
    total,
    inputOnChange2: ((e) => setTotal(e.target.value)) satisfies NonNullable<
      React.ComponentProps<"input">["onChange"]
    >,
    fieldHintText:
      Number(page) > 0 && total && Number(page) === Number(total)
        ? "Saving the last page marks this book finished."
        : "Moving forward logs today as a reading day.",
    whenError: error && { error },
    primaryFullDisabled: busy || !page,
    primaryFullText: busy ? "Saving…" : "Save bookmark",
  });
}
async function pageImage(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return pageJpeg(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function NoteForm({
  isbn,
  notes,
  noteId,
  drafts,
  save,
  remove,
}: {
  isbn: string;
  notes: Note[];
  noteId?: string;
  drafts: Map<string, NoteDraft>;
  save: (note: Note, original?: Note) => Promise<void>;
  remove: (note: Note) => Promise<void>;
}) {
  const [text, setText] = useState(drafts.get(isbn)?.text ?? ""),
    [photo, setPhoto] = useState(drafts.get(isbn)?.photo ?? ""),
    [page, setPage] = useState(drafts.get(isbn)?.page ?? ""),
    [emoji, setEmoji] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [editing, edit] = useState<Note | undefined>();
  const [deleting, requestDelete] = useState("");
  const [focusId, setFocusId] = useState(noteId);
  const pinned = notes.find((note) => note.id === focusId);
  const draft = useRef<NoteDraft>({ text: "", photo: "", page: "" });
  useLayoutEffect(() => {
    if (editing) return;
    if (text || photo || page) drafts.set(isbn, { text, photo, page });
    else drafts.delete(isbn);
  }, [drafts, isbn, text, photo, page, editing]);
  useEffect(() => {
    if (editing) {
      composer.current?.focus();
      composer.current?.scrollIntoView({ block: "center" });
    }
  }, [editing]);
  function reset() {
    setText(editing ? draft.current.text : "");
    setPhoto(editing ? draft.current.photo : "");
    setPage(editing ? draft.current.page : "");
    edit(undefined);
    setEmoji(false);
    setCapturing(false);
    setError("");
    draft.current = { text: "", photo: "", page: "" };
  }
  function startEditing(note: Note) {
    if (!editing) draft.current = { text, photo, page };
    edit(note);
    setText(note.text);
    setPhoto(note.photo || "");
    setPage(note.page?.toString() ?? "");
    setError("");
    requestDelete("");
  }
  async function pick(f?: File) {
    if (!f) return;
    setLoading(true);
    setError("");
    try {
      setPhoto(await pageImage(f));
    } catch {
      setError("This image could not be opened. Choose a JPG, PNG, or WebP image.");
    } finally {
      setLoading(false);
      if (file.current) file.current.value = "";
    }
  }
  return renderScreen("forms_note_form", {
    whenPinnedEditing: pinned && !editing && { quietOnClick: () => setFocusId(undefined) },
    whenPinnedEditing2: (!pinned || editing) && {
      formOnSubmit: (async (e) => {
        e.preventDefault();
        if (busy || loading || capturing || (!text.trim() && !photo)) return;
        setBusy(true);
        setError("");
        try {
          const sourcePage = page === "" ? undefined : Number(page);
          if (
            sourcePage !== undefined &&
            (!Number.isInteger(sourcePage) || sourcePage < 1 || sourcePage > 99999)
          )
            throw Error("Use a page number between 1 and 99999.");
          await save(
            {
              isbn,
              id: editing?.id ?? crypto.randomUUID(),
              text: text.trim(),
              photo: photo || undefined,
              page: sourcePage,
              created: editing?.created ?? Date.now(),
              ...(editing ? { edited: Date.now() } : {}),
            },
            editing,
          );
          reset();
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }) satisfies NonNullable<React.ComponentProps<"form">["onSubmit"]>,
      labelText: editing ? "Edit note" : "New note",
      composer,
      busy,
      text,
      textareaOnChange: ((e) => setText(e.target.value)) satisfies NonNullable<
        React.ComponentProps<"textarea">["onChange"]
      >,
      page,
      notePageNumberOnChange: ((e) => setPage(e.target.value)) satisfies NonNullable<
        React.ComponentProps<"input">["onChange"]
      >,
      whenPhoto: photo && { photo, iconButtonOnClick: () => setPhoto(""), x: X },
      emoji,
      iconButtonOnClick: () => setEmoji(!emoji),
      smile: Smile,
      loading,
      quietOnClick: () => setCapturing(true),
      camera: Camera,
      quietOnClick2: () => file.current?.click(),
      imagePlus: ImagePlus,
      whenEmoji: emoji && {
        rows: ["📖", "✨", "💭", "❤️", "🌿", "✍️", "🔖", "🔥"].map((v) => ({
          v,
          buttonOnClick: () => {
            setText((t) => t + v);
            setEmoji(false);
          },
        })),
      },
      whenCapturing: capturing && {
        pageCapture: PageCapture,
        pageCaptureCancel: () => setCapturing(false),
        pageCaptureAttach: ((image) => {
          setPhoto(image);
          setCapturing(false);
        }) satisfies NonNullable<React.ComponentProps<typeof PageCapture>["attach"]>,
      },
      file,
      inputOnChange: ((e) => void pick(e.target.files?.[0])) satisfies NonNullable<
        React.ComponentProps<"input">["onChange"]
      >,
      whenError: error && { error },
      primaryFullDisabled: busy || loading || capturing || (!text.trim() && !photo),
      primaryFullText: loading
        ? "Preparing photo…"
        : busy
          ? "Saving…"
          : editing
            ? "Save edited note"
            : "Save note",
      whenEditing: editing && { quietFullDisabled: busy || loading, reset },
    },
    whenPinnedEditingError: pinned && !editing && error && { error },
    rowsPinnedEditingPinnedNotes: (pinned ? (editing ? [] : [pinned]) : notes).map((n) => ({
      nId: n.id,
      smallText: new Date(n.created).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
      whenNPage: n.page && { nPage: n.page },
      whenNText: n.text && { nText: n.text },
      whenNPhoto: n.photo && { nPhoto: n.photo },
      ifDeletingNId:
        deleting === n.id
          ? [
              true,
              {
                busy,
                quietOnClick: () => requestDelete(""),
                removeLinkOnClick: async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await remove(n);
                    if (editing?.id === n.id) reset();
                    requestDelete("");
                  } catch (e) {
                    setError(message(e));
                  } finally {
                    setBusy(false);
                  }
                },
              },
            ]
          : [
              false,
              {
                quietDisabled: busy || loading || capturing || !!editing,
                quietOnClick: () => startEditing(n),
                pencil: Pencil,
                quietDisabled2: busy || loading || capturing,
                quietOnClick2: () => requestDelete(n.id),
                trash2: Trash2,
              },
            ],
    })),
  });
}
