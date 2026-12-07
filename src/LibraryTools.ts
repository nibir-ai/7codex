import { renderScreen } from "./screenHost";
import { useRef, useState } from "react";
import { Archive, FolderOpen, Check, File } from "lucide-react";
import { exportBackup, mergeLibrary, readBackup } from "./backup";
import { Dialog } from "./UI";
import { message, type Library } from "./types";

interface Props {
  library: Library;
  change: (next: Library) => Promise<void>;
  tell: (text: string) => void;
}
export function LibraryTools({ library, change, tell }: Props) {
  const [mode, setMode] = useState<"export" | "import" | null>(null);
  const [incoming, setIncoming] = useState<Library | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const preview = incoming ? mergeLibrary(library, incoming) : null;
  function show(next: typeof mode) {
    if (busy) return;
    setIncoming(null);
    setError("");
    setMode(next);
  }
  async function choose(selected?: File) {
    if (!selected) return;
    setBusy(true);
    setError("");
    setIncoming(null);
    try {
      setIncoming(await readBackup(selected));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  async function commit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "export") {
        if (await exportBackup(library)) {
          tell("Library backup saved");
          setMode(null);
        }
      } else if (preview) {
        await change(preview.library);
        tell("Library backup imported");
        setIncoming(null);
        setMode(null);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return renderScreen("library_backup", {
    settingsRowOnClick: () => show("export"),
    archive: Archive,
    settingsRowOnClick2: () => show("import"),
    folderOpen: FolderOpen,
    whenMode: mode && {
      dialog: Dialog,
      dialogClose: () => show(null),
      ifModeExport: mode === "export" ? [true, { archive: Archive }] : [false, { folderOpen: FolderOpen }],
      dialogTitleText: mode === "export" ? "Back up library" : "Restore from backup",
      leadText:
        mode === "export"
          ? "Your backup includes your books, notes, photographs and reading days. Anyone with the file can read them."
          : "Choose a .7codex file. New books, notes and reading logs will be added. Existing items keep their current version.",
      whenModeImport: mode === "import" && {
        file,
        libraryBackupFileOnChange: ((e) => void choose(e.target.files?.[0])) satisfies NonNullable<
          React.ComponentProps<"input">["onChange"]
        >,
        busy,
        secondaryFullOnClick: () => file.current?.click(),
        file2: File,
        secondaryFullText: incoming ? "Choose another file" : "Choose backup file",
        whenPreview: preview && {
          check: Check,
          previewBooks: preview.books,
          previewNotes: preview.notes,
          previewLogs: preview.logs,
        },
      },
      whenError: error && { error },
      whenModeExportPreview: (mode === "export" || preview) && {
        primaryFullDisabled:
          busy || (mode === "import" && !!preview && !preview.books && !preview.notes && !preview.logs),
        primaryFullOnClick: () => void commit(),
        primaryFullText: busy ? "Working…" : mode === "export" ? "Save backup" : "Import backup",
      },
    },
  });
}
