import { useEffect, useId, useRef, useState } from "react";
import {Check} from "lucide-react";

export function ShelfOrder({value,wishlist,change}: {value:string; wishlist:boolean; change:(order:string)=>void}) {
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
  const options=[["default",wishlist?"Purchase priority":"Recently added"],...(wishlist?[["recent","Recently added"]]:[]),["title","Title A–Z"],["author","Author A–Z"]];
  const selected=value==="recent"&&!wishlist?"default":value;
  const label=options.find(([key])=>key===selected)?.[1];
  useEffect(()=>{
    if (!open) return;
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  return <div ref={root} className="shelf-order" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false);}}
    onKeyDown={e=>{if(e.key==="Escape"&&open){e.preventDefault();setOpen(false);trigger.current?.focus();}}}>
    <button ref={trigger} className="order-trigger" aria-label="Sort library" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}>
      <span>Sort · {label}</span>
    </button>
    {open&&<div className="order-choices" id={id} role="group" aria-label="Library order">
      {options.map(([key,name])=><button key={key} aria-pressed={key===selected} onClick={()=>{change(key);setOpen(false);trigger.current?.focus({preventScroll:true});}}>
        {name}{key===selected&&<Check size={15}/>}
      </button>)}
    </div>}
  </div>;
}
