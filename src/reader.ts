import {useCallback,useEffect,useRef,useState} from 'react'
import type {User} from '@supabase/supabase-js'
import {cloud,listenForLinks,recoveryRedirect} from './supabase'
import {cloudAccount,stageLibrary,syncLibrary,type CloudAccount,type Cache,type ConflictInfo} from './cloudLibrary'
import {restore,save,signOut,getCloudCache,ensureCacheKey,wipeCacheKey,type Session} from './storage'
import {defaults,message,type Library,type Preferences,type TasteProfile} from './types'

export type Account=Session|CloudAccount
export const onlineAccount=(a:Account):a is CloudAccount=>'cloudId' in a
export type {ConflictInfo}
export function draftPrefs():Preferences{
 try{return {...defaults,...JSON.parse(localStorage.getItem('7codex.setup')||'{}')}}
 catch{return {...defaults}}
}
export function draftTaste():TasteProfile|undefined{
 try{const raw=localStorage.getItem('7codex.tasteDraft');if(!raw)return undefined;const t=JSON.parse(raw) as TasteProfile;return t&&typeof t==='object'?t:undefined}
 catch{return undefined}
}
export const onboardingDone=()=>localStorage.getItem('7codex.intro')==='done'

export function useReader(){
 const [account,A]=useState<Account|null>(null),[ready,R]=useState(false),[failure,F]=useState(''),[syncing,S]=useState(false),[syncError,E]=useState('')
 const [recovery,V]=useState(false)
 const live=useRef<Account|null>(null),user=useRef<User|null>(null),generation=useRef(0),writing=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const set=useCallback((a:Account|null)=>{live.current=a;A(a)},[])
 const refresh=useCallback(async()=>{
   const u=user.current;if(!u)return
   const seq=generation.current;S(true)
   try{await syncLibrary(u.id);if(seq===generation.current){const a=await cloudAccount(u);if(seq===generation.current){set(a);E('')}}}
   catch(e){if(seq===generation.current)E(navigator.onLine?message(e):'Offline. Changes are saved on this device.')}
   finally{if(seq===generation.current)S(false)}
 },[set])
 const queue=useCallback(()=>{clearTimeout(timer.current);timer.current=setTimeout(()=>void refresh(),150)},[refresh])
 useEffect(()=>{
   let alive=true
   async function enter(u:User|null){
     if(!alive)return
     const seq=++generation.current;user.current=u;E('');S(false)
     try {
       let a:Account|null
       if(u){await ensureCacheKey();
         a=await cloudAccount(u)
         if(!onboardingDone()&&localStorage.getItem('7codex.setup')){
           // Pull the account's saved preferences before applying a new reader's choices.
           try {await syncLibrary(u.id);a=await cloudAccount(u)}catch{ /* A new offline session keeps its pending preferences. */ }
           if(alive && seq===generation.current && localStorage.getItem('7codex.applySetup')==='yes'){
             const existing=(await getCloudCache<Cache>(u.id))?.items||{}
             if(!Object.keys(existing).length){const dt=draftTaste();await stageLibrary(a,{...a.library,readerName:a.name,preferences:draftPrefs(),...(dt&&!a.library.taste?{taste:dt}:{})});a=await cloudAccount(u)}
           }
         }
       }else a=await restore()
       if(!alive||seq!==generation.current)return
       set(a);F('');R(true)
       if(a){localStorage.setItem('7codex.intro','done');localStorage.removeItem('7codex.applySetup');if(u)queue()}
     }catch(e){if(alive && seq===generation.current){F(message(e));R(true)}}
   }
   const {data:sub}=cloud.auth.onAuthStateChange((event,session)=>{
     if(event==='PASSWORD_RECOVERY'||(session&&(sessionStorage.getItem('7codex.recovery')==='yes'||recoveryRedirect()))){sessionStorage.setItem('7codex.recovery','yes');V(true)}
     if(event==='SIGNED_OUT'){V(false);sessionStorage.removeItem('7codex.recovery')}
     if(event==='SIGNED_OUT'||event==='INITIAL_SESSION'||(session&&user.current?.id!==session.user.id)){setTimeout(()=>void enter(session?.user??null),0)}
   })
   const onRecovery=()=>V(true);window.addEventListener('7codex-recovery',onRecovery);
   void listenForLinks(err=>{if(alive)F(err)})
   const onOnline=()=>{if(document.visibilityState==='visible')queue()}
   window.addEventListener('online',onOnline);document.addEventListener('visibilitychange',onOnline)
   const poll=setInterval(()=>{if(navigator.onLine&&document.visibilityState==='visible'&&user.current)queue()},45000)
   return()=>{alive=false;window.removeEventListener('7codex-recovery',onRecovery);sub.subscription.unsubscribe();window.removeEventListener('online',onOnline);document.removeEventListener('visibilitychange',onOnline);clearTimeout(timer.current);clearInterval(poll)}
 },[set,queue])
 async function change(library:Library){
   const a=live.current;if(!a)throw Error('Log in to save this change.')
   if(writing.current)throw Error('Your last change is still saving. Try again.')
   writing.current=true
   try{
     if(onlineAccount(a)){
       const u=user.current;if(!u||u.id!==a.cloudId)throw Error('Your session has changed. Log in again.')
       await stageLibrary(a,library);const next=await cloudAccount(u);if(user.current?.id===u.id){set(next);queue()}
     }else set(await save(a,library))
   }catch(e){if(!onlineAccount(a))set(await restore());else if(user.current)set(await cloudAccount(user.current));throw e}
   finally{writing.current=false}
 }
 async function deviceDone(s:Session){const dt=draftTaste();s=await save(s,{...s.library,preferences:s.library.preferences||draftPrefs(),...(dt&&!s.library.taste?{taste:dt}:{})});localStorage.setItem('7codex.intro','done');localStorage.removeItem('7codex.applySetup');localStorage.removeItem('7codex.tasteDraft');set(s)}
async function saveTasteDraft(t:TasteProfile){localStorage.setItem('7codex.tasteDraft',JSON.stringify(t));const a=live.current;if(a&&onlineAccount(a)&&user.current){await stageLibrary(a,{...a.library,taste:t});set(await cloudAccount(user.current));queue()}else if(a){set(await save(a as Session,{...a.library,taste:t}))}}
 async function logout(){
   const a=live.current
   if(a&&onlineAccount(a)){const {error}=await cloud.auth.signOut({scope:'local'});if(error)throw error}
   generation.current++;user.current=null;signOut();wipeCacheKey();set(null);E('');S(false)
 }
 return {account,ready,failure,clearFailure:()=>F(''),syncError,syncing,refresh,change,deviceDone,saveTasteDraft,logout,setAccount:set,recovery}
}

