import { useRef, useState } from "react";
import {Archive, FolderOpen, Check, File} from "lucide-react";
import { exportBackup, mergeLibrary, readBackup } from "./backup";
import { Dialog } from "./UI";
import { message, type Library } from "./types";

interface Props {
  library: Library;
  change: (next: Library) => Promise<void>;
  tell: (text: string) => void;
}
export function LibraryTools({ library, change, tell }: Props) {
  const [mode, setMode] = useState<"export"|"import"|null>(null);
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
    setBusy(true);setError("");setIncoming(null);
    try {setIncoming(await readBackup(selected));}
    catch(e){setError(message(e));}
    finally{setBusy(false);if(file.current)file.current.value="";}
  }
  async function commit() {
    if(busy)return;
    setBusy(true);setError("");
    try {
      if(mode==="export"){
        if(await exportBackup(library)){tell("Library backup saved");setMode(null);}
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
    </div>
    {mode&&<Dialog close={()=>show(null)}>
      <div className="dialog-icon">{mode==="export"?<Archive/>:<FolderOpen/>}</div>
      <h2 id="dialog-title">{mode==="export"?"Back up library":"Restore from backup"}</h2>
      <p className="lead">{mode==="export"
        ?"Your backup includes your books, notes, photographs and reading days. Anyone with the file can read them."
        :"Choose a .7codex file. New books, notes and reading logs will be added. Existing items keep their current version."}</p>
      {mode==="import"&&<>
        <input ref={file} aria-label="Library backup file" type="file" hidden onChange={e=>void choose(e.target.files?.[0])}/>
        <button className="secondary full" disabled={busy} onClick={()=>file.current?.click()}><File/>{incoming?"Choose another file":"Choose backup file"}</button>
        {preview&&<p className="notice" role="status"><Check size={16}/>{preview.books} new books · {preview.notes} new notes · {preview.logs} new reading logs</p>}
      </>}
      {error&&<p role="alert" className="notice error">{error}</p>}
      {(mode==="export"||preview)&&<button className="primary full" disabled={busy || (mode==="import"&&!!preview&&!preview.books&&!preview.notes&&!preview.logs)}
        onClick={()=>void commit()}>{busy?"Working…":mode==="export"?"Save backup":"Import backup"}</button>}
    </Dialog>}
  </>;
}
