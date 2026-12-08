import {useEffect,useState,type CSSProperties} from 'react'
import {AnimatePresence,motion,useReducedMotion} from 'motion/react'
import {Check, ScanLine} from 'lucide-react';
import {AuthForm,type AccountMode} from './Auth'
import {Brand,colors} from './Identity'
import {TasteSetup} from './TasteSetup'
import {type Preferences,type TasteProfile} from './types'
import type {Session} from './storage'

export const spring={type:'spring',stiffness:365,damping:32} as const

/** Minimal scan demo: a cover, a corner frame, a sweeping scan line, then
 *  the verdict chips cycle Owned → Wishlist → New. Purely decorative. */
function ScanDemo({reduced}:{reduced:boolean}){
  const verdicts=[
    {label:'You own this', cls:'owned'},
    {label:'Another edition on your shelf', cls:'edition'},
    {label:'On your wishlist', cls:'wishlist'},
  ]
  const [i,setI]=useState(0)
  useEffect(()=>{
    if(reduced) return
    const t=setInterval(()=>setI(v=>(v+1)%verdicts.length),2600)
    return ()=>clearInterval(t)
  },[reduced])
  const v=verdicts[i]
  return <div className="scan-demo" aria-hidden="true">
    <div className="scan-demo-cover">
      <img src="/art/9780441172719.webp" alt=""/>
      <span className="scan-frame tl"/><span className="scan-frame tr"/><span className="scan-frame bl"/><span className="scan-frame br"/>
      {!reduced && <motion.span className="scan-sweep"
        animate={{top:['12%','82%','12%']}}
        transition={{duration:2.6,repeat:Infinity,ease:'easeInOut',times:[0,0.5,1]}}/>}
    </div>
    <div className="scan-demo-verdicts">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={v.cls} className={'verdict-chip '+v.cls}
          initial={reduced?false:{opacity:0,y:8,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-6}}
          transition={{type:'spring',stiffness:380,damping:28}}>
          {v.cls==='owned'?<Check size={14}/>:<ScanLine size={14}/>}{v.label}
        </motion.span>
      </AnimatePresence>
      <span className="scan-demo-isbn">978-0-441-17271-9 · Dune · Frank Herbert</span>
    </div>
  </div>
}

export function Onboarding({returning,recovery=false,replay=false,prefs,update,deviceDone,finishReplay,onBackRef,saveTaste}:{returning:boolean;recovery?:boolean;replay?:boolean;prefs:Preferences;update:(p:Preferences)=>void;deviceDone:(s:Session)=>Promise<void>;finishReplay?:()=>void;onBackRef:(fn:()=>boolean)=>void;saveTaste?:(t:TasteProfile)=>Promise<void>}){
  const [step,S]=useState(recovery||returning?1:0)
  const [mode,M]=useState<AccountMode>(recovery?'recovery':returning?'login':'device-signup')
  const [pendingSession,setPending]=useState<Session|null>(null)
  const reduced=!!useReducedMotion()||!prefs.motion
  useEffect(()=>{if(recovery){S(1);M('recovery')}},[recovery])
  const back=()=>{
    if(recovery) return false
    if(step===2){S(1);return true}
    if(step===1){S(0);return true}
    if(replay){finishReplay?.();return true}
    return false
  }
  onBackRef(back)
  const completeAuth=async(s:Session)=>{
    // Brand-new accounts get the taste questionnaire before entering the
    // scanner; returning users go straight in.
    if(!returning&&!recovery&&!replay){setPending(s);S(2);return}
    await deviceDone(s)
  }
  const word=(text:string)=>text.split(' ').map((w,i)=>(
    <motion.span key={i} className="word" initial={reduced?false:{opacity:0,y:18}} animate={{opacity:1,y:0}} transition={{delay:0.05+i*0.07,type:'spring',stiffness:300,damping:26}}>{w}{' '}</motion.span>
  ))
  return <main className="first-run clean" style={{'--accent':colors[prefs.accent]} as CSSProperties}>
  <header className="entry-bar clean">
    <Brand/>
    {step===0 && !replay
      ? <button className="entry-login" onClick={()=>{M('device');S(1)}}>Log in</button>
      : !recovery && <button className="entry-login" onClick={()=>{if(replay){finishReplay?.()}else{S(0);M('device-signup')}}}>{replay?'Done':'Back'}</button>}
  </header>
  <div className="clean-layout">
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={step} className="clean-panel"
        initial={reduced?false:{opacity:0,x:step>=1?28:-28}} animate={{opacity:1,x:0}} exit={{opacity:0,x:step>=1?-20:20}}
        transition={{duration:reduced?0:.28,ease:[.22,.9,.24,1]}}>
        {step===2 ? <TasteSetup
          onDone={async(t)=>{if(pendingSession&&saveTaste){try{await saveTaste(t)}catch{/* library saved without taste */}}if(pendingSession)await deviceDone(pendingSession);finishReplay?.()}}
          onSkip={async()=>{if(pendingSession)await deviceDone(pendingSession);finishReplay?.()}}
        /> : step===0 ? <>
          <p className="clean-eyebrow">Private bookshelf</p>
          <h1>{word('Know before you buy.')}</h1>
          <p className="intro-copy">Point your camera at any book. In one second you'll know if you own it, want it, or have already lent it out — even offline.</p>
          <div className="clean-ctas">
            <motion.button className="primary advance clean-cta" whileTap={reduced?undefined:{scale:.97}} onClick={()=>{M('device-signup');S(1)}}>
              <ScanLine size={18}/>Start scanning — no account needed
            </motion.button>
            <button className="text-button" onClick={()=>{M('signup');S(1)}}>Sync across devices instead</button>
          </div>
          <ul className="clean-points">
            <li><Check size={15}/>Works fully offline, encrypted on this device</li>
            <li><Check size={15}/>Duplicate &amp; lent-book warnings in shops</li>
            <li><Check size={15}/>Reading log stays secondary — scan first</li>
          </ul>
        </> : <>
          <AuthForm mode={mode} setMode={M} deviceDone={completeAuth} recovered={()=>{sessionStorage.removeItem('7codex.recovery');location.replace('/')}}/>
          {replay && <button className="text-button" onClick={finishReplay}>Done</button>}
        </>}
      </motion.div>
    </AnimatePresence>
    {step===0 && <ScanDemo reduced={reduced}/>}
  </div>
  </main>
}
