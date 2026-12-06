import {useCallback, useEffect, useRef, useState} from "react";

/** Browser navigation, Android Back and the sheet controls share one trail. */
export function useSheets<T>(onExit:()=>void) {
  const [current,setCurrent]=useState<T|null>(null);
  const trail=useRef<T[]>([]), depth=useRef(0), token=useRef(""), moving=useRef(false);
  const exit=useRef(onExit);exit.current=onExit;
  const push=useCallback((next:T)=>{
    if(moving.current)return;
    if(depth.current===0)token.current=crypto.randomUUID();
    trail.current.splice(depth.current,Infinity,next);
    depth.current=trail.current.length;
    history.pushState({...history.state,sevenSheet:token.current,depth:depth.current},"");
    setCurrent(next);
  },[]);
  const replace=useCallback((next:T)=>{
    if(!depth.current){push(next);return;}
    trail.current[depth.current-1]=next;setCurrent(next);
  },[push]);
  const rewind=useCallback((all:boolean)=>{
    if(moving.current||!depth.current)return;
    const count=all?depth.current:1;
    if(history.state?.sevenSheet===token.current){
      moving.current=true;history.go(-count);
    }else{
      depth.current-=count;setCurrent(trail.current[depth.current-1]??null);
      if(!depth.current)exit.current();
    }
    if(all){trail.current=[];token.current="";}
  },[]);
  useEffect(()=>{
    const pop=(event:PopStateEvent)=>{
      const prior=depth.current;
      const marked=event.state?.sevenSheet===token.current?Number(event.state.depth):0;
      depth.current=Number.isInteger(marked)&&marked>0?Math.min(trail.current.length,marked):0;
      moving.current=false;
      setCurrent(trail.current[depth.current-1]??null);
      if(prior&&!depth.current)exit.current();
    };
    window.addEventListener("popstate",pop);return ()=>window.removeEventListener("popstate",pop);
  },[]);
  const dismiss=useCallback(()=>{
    if(depth.current)rewind(true);
    else {trail.current=[];token.current="";}
  },[rewind]);
  return {current,push,replace,back:()=>rewind(false),dismiss};
}
