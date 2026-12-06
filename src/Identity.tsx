import {useEffect,useRef} from 'react'
import {animate,useReducedMotion} from 'motion/react'
import {Check} from 'lucide-react'
import {type Accent} from './types'

export function Mark({className=''}:{className?:string}){return <svg className={'mark '+className} viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M12 10h44L28 54H13l21-32H4z"/><path fill="currentColor" opacity=".58" d="m48 30 10-16v10L39 54h-7z"/></svg>}
export function Brand(){return <span className="brand"><Mark/><span>7codex</span></span>}
export const colors:Record<Accent,string>={iris:'#bcacff',coral:'#ffa284',citrus:'#e1e898',mint:'#9de1bd'}
export function Swatches({value,change}:{value:Accent;change:(c:Accent)=>void}){return <div className="swatches" role="group" aria-label="Accent color">{(Object.keys(colors) as Accent[]).map(k=><button key={k} type="button" aria-label={k+' accent'} aria-pressed={value===k} title={k} style={{backgroundColor:colors[k]}} onClick={()=>{if(value!==k)change(k)}}>{value===k&&<Check size={17}/>}</button>)}</div>}
export function Dial({value,max,accent,large=false,reduce=false}:{value:number;max:number;accent:string;large?:boolean;reduce?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null),prior=useRef(0),system=useReducedMotion()
 useEffect(()=>{
   const canvas=ref.current!,ctx=canvas.getContext('2d')!,size=large?290:90,dpr=Math.min(window.devicePixelRatio||1,2)
   canvas.width=size*dpr;canvas.height=size*dpr;ctx.scale(dpr,dpr)
   function paint(n:number){
     prior.current=n;ctx.clearRect(0,0,size,size);ctx.save();ctx.translate(size/2,size/2)
     const count=large?70:36,r=size*.43
     for(let i=0;i<count;i++){ctx.save();ctx.rotate(i*2*Math.PI/count);ctx.strokeStyle=i/count<n?accent:'#39383e';ctx.lineCap='round';ctx.lineWidth=large?3.1:2.9;ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(0,-r+(large?(i%5===0?20:12):9));ctx.stroke();ctx.restore()}
     ctx.restore()
   }
   const end=Math.min(1,value/Math.max(1,max))
   if(reduce||system){paint(end);return}
   const control=animate(prior.current,end,{type:'spring',stiffness:95,damping:20,onUpdate:paint})
   return()=>control.stop()
 },[value,max,accent,large,system,reduce])
 return <canvas className={large?'dial large':'dial'} ref={ref} aria-hidden="true"/>
}

