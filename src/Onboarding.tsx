import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {AnimatePresence,motion,useReducedMotion} from 'motion/react'
import {Check, Rotate3d, ScanLine, SlidersHorizontal, UserRound} from 'lucide-react';
import {AuthForm,type AccountMode} from './Auth'
import {Brand,Dial,Mark,Swatches,colors} from './Identity'
import {type Preferences} from './types'
import type {Session} from './storage'

const chapter=['Welcome','Reading goal','Account']
export const spring={type:'spring',stiffness:365,damping:32} as const

// A six-faced paperback with a printed spine, leaf edges and an independently
// lit jacket. Turning it exposes the actual EAN-13 for this edition.
function Edition({reduced}:{reduced:boolean}){
 const [back,B]=useState(false),[tilt,T]=useState({x:0,y:0}),start=useRef<number|null>(null)
 const turn=()=>{B(v=>!v)}
 return <div className="edition exhibit"><div className="stage-grid"/><div className="register tl"/><div className="register tr"/><div className="register bl"/><div className="register br"/>
 <div className="exhibit-id"><span className="signal-dot"/> ISBN / 9780441172719</div>
 <div className="book-scene" onPointerMove={e=>{if(reduced||e.pointerType!=='mouse')return;const r=e.currentTarget.getBoundingClientRect();T({x:((e.clientX-r.left)/r.width-.5)*12,y:((e.clientY-r.top)/r.height-.5)*8})}} onPointerLeave={()=>T({x:0,y:0})} onPointerDown={e=>{start.current=e.clientX}} onPointerUp={e=>{if(start.current!==null&&Math.abs(e.clientX-start.current)>30)turn();start.current=null}}>
 <div className="ground-shadow"/><div className="edition-float"><motion.div className="paperback" initial={false} animate={{rotateX:reduced?0:8-tilt.y,rotateY:(back?158:-26)+(reduced?0:tilt.x),rotateZ:back?-5:7}} transition={reduced?{duration:0}:{type:'spring',stiffness:105,damping:19,mass:1.1}}>
 <div className="jacket front"><img src="/art/9780441172719.webp" alt={back?'':'Dune by Frank Herbert'}/></div>
 <div className="jacket rear"><div className="back-text"><b>DUNE</b><span>FRANK HERBERT</span></div><div className="dune-lines"/><div className="printed-code"><img alt="ISBN barcode for Dune" src="/art/dune-barcode.png"/></div>{back&&<i className="sample-laser"/>}</div>
 <div className="book-spine"><span>FRANK HERBERT</span><b>DUNE</b></div><div className="book-edge"/><div className="book-top"/><div className="book-bottom"/></motion.div></div></div>
 <button className="turn-book" onClick={turn} aria-label={back?'Show book cover':'Turn book to see ISBN'}><Rotate3d size={16}/>{back?'Show cover':'Turn book'}</button></div>
}
function Rhythm({prefs}:{prefs:Preferences}){
 return <div className="rhythm-exhibit exhibit"><div className="stage-grid"/><div className="rhythm-face"><Dial value={prefs.goal} max={7} accent={colors[prefs.accent]} large reduce={!prefs.motion}/><div className="goal-digit"><motion.b key={prefs.goal} initial={{y:7,opacity:.2}} animate={{y:0,opacity:1}}>{prefs.goal}</motion.b><span>days / week</span></div></div><div className="meter-days" aria-hidden="true">{Array.from({length:7},(_,i)=><motion.i key={i} animate={{backgroundColor:i<prefs.goal?colors[prefs.accent]:'#3b3a40',scaleY:i<prefs.goal?1:.65}}/>)}</div></div>
}
export function Onboarding({returning,recovery=false,replay=false,prefs,update,deviceDone,finishReplay,onBackRef}:{returning:boolean;recovery?:boolean;replay?:boolean;prefs:Preferences;update:(p:Preferences)=>void;deviceDone:(s:Session)=>Promise<void>;finishReplay?:()=>void;onBackRef:(fn:()=>boolean)=>void}){
 const [step,S]=useState(replay?1:returning||recovery?2:0),[direction,D]=useState(1),[mode,M]=useState<AccountMode>(recovery?'recovery':returning?'login':'signup')
 useEffect(()=>{if(recovery){S(2);M('recovery')}},[recovery])
 const reduced=!!useReducedMotion()||!prefs.motion
 const [customizing,customize]=useState(replay)
 const steps=recovery?[2]:replay?[0,1]:customizing?[0,1,2]:[0,2]
 const position=steps.indexOf(step)+1
 const go=(n:number)=>{if(n===1)customize(true);D(n>=step?1:-1);S(n)}
 const back=()=>{if(recovery)return false;if(position>1){go(steps[position-2]);return true}if(replay){finishReplay?.();return true}return false}
 onBackRef(back)
 const touch=useRef<{x:number;y:number}|null>(null),canSwipe=step<2
 return <main className="first-run" style={{'--accent':colors[prefs.accent]} as CSSProperties}>
 <header className="entry-bar"><Brand/>{replay?<button className="entry-login" onClick={finishReplay}>Done <Check size={16}/></button>:step!==2?<button className="entry-login" onClick={()=>{M('login');go(2)}}>Log in </button>:!recovery&&<button className="entry-login" onClick={()=>{M('signup');go(0)}}>Overview</button>}</header>
 <div className={'entry-layout step-'+step} onTouchStart={e=>{if((e.target as HTMLElement).closest('button,input,.book-scene'))return;touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY}}} onTouchEnd={e=>{const t=touch.current;touch.current=null;if(!t||!canSwipe)return;const dx=e.changedTouches[0].clientX-t.x,dy=e.changedTouches[0].clientY-t.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*2){if(dx<0&&step<1)go(step+1);if(dx>0&&step>0)go(step-1)}}}>
 <div className="entry-content">
 <div className="entry-progress" aria-label={'Setup step '+position+' of '+steps.length}>{steps.map(i=><span className={i<=step?'on':''} key={i}/>)}<small>{String(position).padStart(2,'0')} / {String(steps.length).padStart(2,'0')}</small></div>
 <AnimatePresence mode="wait" initial={false}><motion.div key={step===2?'account':step} initial={reduced?false:{opacity:0,x:direction*25}} animate={{opacity:1,x:0}} exit={reduced?{}:{opacity:0,x:-direction*18}} transition={{duration:reduced?0:.25}}>
 {step===0?<><h1>Build your<br/><em>bookshelf.</em></h1><p className="intro-copy">Scan a book you find. Keep why you want to read it, where you left off, and the passages you want to find again.</p><div className="entry-choices"><button className="primary advance" onClick={()=>go(replay?1:2)}>{replay?"Set reading goal":"Get started"} </button>{!replay&&<button className="text-button" onClick={()=>go(1)}>Set a reading goal</button>}</div></>:step===1?<><h1>Set your<br/><em>reading pace.</em></h1><p className="intro-copy">How many days a week do you want to read?</p><div className="goal-picker" role="group" aria-label="Weekly reading goal">{Array.from({length:7},(_,i)=><button key={i} aria-label={(i+1)+' days per week'} aria-pressed={prefs.goal===i+1} onClick={()=>{update({...prefs,goal:i+1})}}>{i+1}</button>)}</div><div className="accent-line"><span>Accent color</span><Swatches value={prefs.accent} change={accent=>update({...prefs,accent})}/></div><div className="setup-actions"><button className="round" aria-label="Previous step" onClick={()=>go(0)}>Back</button><button className="primary advance" onClick={()=>replay?finishReplay?.():go(2)}>{replay?'Save preferences':'Continue'}</button></div></>:<AuthForm mode={mode} setMode={M} deviceDone={deviceDone} recovered={()=>{sessionStorage.removeItem('7codex.recovery');location.replace('/')}}/>}
 </motion.div></AnimatePresence></div>
 <div className="entry-stage"><AnimatePresence mode="wait" initial={false}><motion.div key={step} className="stage-inner" initial={reduced?false:{opacity:0,scale:.94,y:12}} animate={{opacity:1,scale:1,y:0}} exit={reduced?{}:{opacity:0,scale:.95}} transition={{duration:reduced?0:.32}}>
 {step===0?<Edition reduced={reduced}/>:step===1?<Rhythm prefs={prefs}/>:<div className="card-exhibit exhibit"><div className="stage-grid"/><div className="reader-pass"><div className="pass-top"><Brand/><span>Reader card</span></div><div className="pass-press"><Mark/></div><div className="pass-bottom"><span>Personal library</span><div className="mini-code"/></div></div></div>}
 </motion.div></AnimatePresence></div></div>
 <div className="entry-foot">{steps.map(i=>{const s=chapter[i],I=[ScanLine,SlidersHorizontal,UserRound][i];return <button disabled={recovery||i>step||i===step} aria-current={i===step?'step':undefined} key={s} onClick={()=>go(i)}><I size={15}/>{s}{i<step&&<Check size={13}/>}</button>})}</div></main>
}

