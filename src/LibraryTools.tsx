import { useRef, useState } from "react";
import {Archive, FolderOpen, Check, File} from "lucide-react";
import { exportBackup, mergeLibrary, readBackup } from "./backup";
import { importCsv, libraryToCsv, mergeImport } from "./csv";
import { Dialog } from "./UI";
import { message, type Library } from "./types";

interface Props {
  library: Library;
  change: (next: Library) => Promise<void>;
  tell: (text: string) => void;
}
export function LibraryTools({ library, change, tell }: Props) {
  const [mode, setMode] = useState<"export"|"import"|"csv-import"|"csv-export"|null>(null);
  const [csvPreview, setCsvPreview] = useState<{ added: number; skipped: number } | null>(null);
  const [csvLibrary, setCsvLibrary] = useState<ReturnType<typeof importCsv>["library"] | null>(null);
  const [incoming,setIncoming] = useState<Library|null>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const preview = incoming ? mergeLibrary(library,incoming) : null;
  function show(next:typeof mode) {
    if(busy)return;
    setIncoming(null);setError("");setMode(next);
  }
  async function choose(selected?:File) {
    if(!selected)return;
    setBusy(true);setError("");setIncoming(null);setCsvPreview(null);setCsvLibrary(null);
    try {
      if(mode==="csv-import"){
        const text = await selected.text();
        const parsed = importCsv(text);
        const merged = mergeImport(library, parsed.library);
        setCsvLibrary(merged.library); setCsvPreview({ added: merged.added, skipped: merged.skipped });
      } else setIncoming(await readBackup(selected));
    }
    catch(e){setError(message(e));}
    finally{setBusy(false);if(file.current)file.current.value="";}
  }
  function downloadCsv() {
    const blob = new Blob([libraryToCsv(library)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "7codex-library.csv"; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    tell("CSV exported"); setMode(null);
  }
  async function commit() {
    if(busy)return;
    setBusy(true);setError("");
    try {
      if(mode==="export"){
        if(await exportBackup(library)){tell("Library backup saved");setMode(null);}
      }else if(mode==="csv-export"){
        downloadCsv();
      }else if(mode==="csv-import"&&csvLibrary){
        await change(csvLibrary);tell("Books imported from CSV");setCsvLibrary(null);setCsvPreview(null);setMode(null);
      }else if(preview){
        await change(preview.library);tell("Library backup imported");setIncoming(null);setMode(null);
      }
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <>
    <h3 className="section-title">Backups</h3>
    <div className="group">
      <button className="settings-row" onClick={()=>show("export")}><Archive/><span><b>Back up library</b><small>Save books, notes, page scans and reading history</small></span></button>
      <button className="settings-row" onClick={()=>show("import")}><FolderOpen/><span><b>Restore from backup</b><small>Merge a 7codex backup into this shelf</small></span></button>
      <button className="settings-row" onClick={()=>show("csv-import")}><FolderOpen/><span><b>Import Goodreads / StoryGraph CSV</b><small>Move your ratings and shelves over</small></span></button>
      <button className="settings-row" onClick={()=>show("csv-export")}><Archive/><span><b>Export CSV</b><small>Goodreads-compatible spreadsheet</small></span></button>
    </div>
    {mode&&<Dialog close={()=>show(null)}>
      <div className="dialog-icon">{mode==="export"?<Archive/>:<FolderOpen/>}</div>
      <h2 id="dialog-title">{{export:"Back up library","csv-export":"Export CSV","csv-import":"Import CSV",import:"Restore from backup"}[mode]}</h2>
      <p className="lead">{{
        export:"Your backup includes your books, notes, photographs and reading days. Anyone with the file can read them.",
        "csv-export":"A Goodreads-compatible spreadsheet of your books, ratings and tags. Photos and notes stay in the .7codex backup.",
        "csv-import":"Choose a Goodreads or StoryGraph CSV export. Books you already have keep your current version.",
        import:"Choose a .7codex file. New books, notes and reading logs will be added. Existing items keep their current version.",
      }[mode]}</p>
      {(mode==="import"||mode==="csv-import")&&<>
        <input ref={file} aria-label="Library backup file" type="file" hidden accept={mode==="csv-import"?".csv,text/csv":".7codex"} onChange={e=>void choose(e.target.files?.[0])}/>
        <button className="secondary full" disabled={busy} onClick={()=>file.current?.click()}><File/>{incoming||csvPreview?"Choose another file":"Choose backup file"}</button>
        {preview&&<p className="notice" role="status"><Check size={16}/>{preview.books} new books · {preview.notes} new notes · {preview.logs} new reading logs</p>}
        {csvPreview&&<p className="notice" role="status"><Check size={16}/>{csvPreview.added} new books · {csvPreview.skipped} skipped (already on your shelf or no ISBN)</p>}
      </>}
      {error&&<p role="alert" className="notice error">{error}</p>}
      {(mode==="export"||mode==="csv-export"||preview||csvPreview)&&<button className="primary full" disabled={busy || (mode==="import"&&!!preview&&!preview.books&&!preview.notes&&!preview.logs)}
        onClick={()=>void commit()}>{busy?"Working…":mode==="export"?"Save backup":mode==="csv-export"?"Download CSV":mode==="csv-import"?"Import books":"Import backup"}</button>}
    </Dialog>}
  </>;
}
