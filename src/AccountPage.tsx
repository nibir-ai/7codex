import {useEffect,useState} from 'react'
import {Check, Cloud, CloudOff, Download, KeyRound, LockKeyhole, LogOut, Palette, RefreshCw, RotateCcw, ShieldCheck, Trash2, UserRound} from 'lucide-react';
import {cloud} from './supabase'
import {authReturn} from './supabase'
import {changeDevicePassword,clearCloudCache,forgetDeviceAccount,readDeviceLibrary,type Session} from './storage'
import {resolveConflict} from './cloudLibrary'
import {onlineAccount,type Account} from './reader'
import {Dialog} from './UI'
import {Swatches} from './Identity'
import {LibraryTools} from './LibraryTools'
import {androidReader,ReaderDevice} from './native'
import {BookOpen,Flame} from 'lucide-react'
import {mergeLibrary} from './backup'
import {defaults,message,type Library,type Preferences} from './types'
import {MARKETS,sanitizeMarket} from './market'

type Action='name'|'password'|'delete'|'import'|'conflicts'|null
interface Props{requestDelete:boolean;consumeDelete:()=>void;account:Account;change:(l:Library)=>Promise<void>;refresh:()=>Promise<void>;syncing:boolean;syncError:string;logout:()=>Promise<void>;updatedLocal:(s:Session)=>void;tour:()=>void;tell:(s:string)=>void}
export function AccountPage({requestDelete,consumeDelete,account:a,change,refresh,syncing,syncError,logout,updatedLocal,tour,tell}:Props){
 const [action,A]=useState<Action>(null),[value,V]=useState(''),[secret,P]=useState(''),[busy,B]=useState(false),[error,E]=useState('')
 useEffect(()=>{if(requestDelete){A('delete');consumeDelete()}},[requestDelete,consumeDelete])
 const [pendingGoal,setPendingGoal]=useState<number|null>(null);
 const isCloud=onlineAccount(a),prefs=a.library.preferences||defaults
 function start(which:Action){V(which==='name'?a.name:'');P('');E('');A(which)}
 async function task(fn:()=>Promise<void>){if(busy)return;B(true);E('');try{await fn()}catch(e){E(message(e))}finally{B(false)}}
 async function pref(p:Partial<Preferences>){await task(async()=>{await change({...a.library,preferences:{...prefs,...p}})})}
 async function submit(){
   if(action==='name'){const name=value.trim();if(!name)throw Error('Enter a reader name.');await change({...a.library,readerName:name});tell('Reader name updated')}
   if(action==='password'){
     if(isCloud){const {error}=await cloud.auth.resetPasswordForEmail(a.email,{redirectTo:authReturn(true)});if(error)throw error;tell('Password reset link sent')}
     else {updatedLocal(await changeDevicePassword(a,secret,value));tell('Password updated')}
   }
   if(action==='import'){
     const {library:l}=await readDeviceLibrary(value,secret)
     await change(mergeLibrary(a.library,l).library);tell('Device library imported')
   }
   if(action==='delete'){
     if(value.trim()!==a.email)throw Error('Enter your account email to confirm.')
     if(isCloud){
       const r=await cloud.functions.invoke('account-delete',{body:{confirm:true}})
       if(r.error){const code=await r.error.context?.json?.().catch(()=>null);throw Error(code?.code==='RECENT_SIGN_IN_REQUIRED'?'Log out and sign in again before deleting your account.':'Could not delete the account. Sign in again and retry.')}
       await clearCloudCache(a.cloudId)
     }else await forgetDeviceAccount(a,secret)
     await logout();return
   }
   A(null)
 }
 const row=(Icon:typeof UserRound,title:string,detail:string,fn:()=>void)=><button className="settings-row" disabled={busy} onClick={fn}><Icon/><span><b>{title}</b><small>{detail}</small></span></button>
 return <div className="account-page">
 <section className="identity-card"><div className="avatar big">{a.name.trim().slice(0,1).toUpperCase()}</div><div><h2>{a.name}</h2><p>{a.email}</p></div><button className="secondary" onClick={()=>start('name')}>Edit name</button></section>
 <div className="account-columns"><section><h3 className="section-title">Library</h3><div className="group">
 <div className="sync-row">{isCloud?<Cloud/>:<LockKeyhole/>}<span><b>{isCloud?'Synced account':'Device library'}</b><small>{isCloud?(syncing?'Syncing changes…':a.conflicts.length?'Resolve changes from another device':syncError|| (a.pending?a.pending+' changes waiting to sync':'Changes saved to Supabase')):'Encrypted and saved on this device'}</small></span>{isCloud&&<button className="round" aria-label="Sync now" onClick={()=>void refresh()}><RefreshCw size={17} className={syncing?'spin':''}/></button>}</div>
 {isCloud&&a.conflicts.length>0&&row(CloudOff,'Review conflicts',a.conflicts.length+' items',()=>start('conflicts'))}
 {isCloud&&row(Download,'Import device library','Bring in books and notes from an earlier install',()=>start('import'))}
 {row(RotateCcw,'Revisit setup','Reading goal and accent',tour)}</div>
 {androidReader&&<><h3 className="section-title">Home screen widgets</h3><div className="group">
 {([['desk','Continue reading','Your book and bookmark',BookOpen],['week','Reading week','Your streak and weekly goal',Flame]] as const).map(([kind,title,detail,Icon])=>
 <button key={kind} className="settings-row" onClick={()=>void ReaderDevice.pinWidget({kind}).then(result=>{if(!result.requested)tell('Open your home screen’s widget picker and choose 7codex.')}).catch(()=>tell('Open your home screen’s widget picker and choose 7codex.'))}><Icon/><span><b>{title}</b><small>{detail}</small></span></button>)}</div></>}
 <LibraryTools library={a.library} change={change} tell={tell}/><h3 className="section-title">Access</h3><div className="group">{row(KeyRound,isCloud?'Reset password':'Change password',isCloud?'Send a recovery link to your email':'Choose a new library password',()=>start('password'))}
 {row(LogOut,'Log out',isCloud&&a.pending?'Pending changes will sync on your next login':'Close this reader session',()=>void task(logout))}
 {row(Trash2,'Delete account','Permanently delete your library and profile',()=>start('delete'))}</div></section>
 <section><h3 className="section-title">Preferences</h3><div className="group pref-group"><div className="setting-title"><Palette/><b>Accent color</b></div><Swatches value={prefs.accent} change={accent=>void pref({accent})}/>
 <div className="weekly-preference"><div><b>Reading goal</b><small>{pendingGoal??prefs.goal} {(pendingGoal??prefs.goal)===1?'day':'days'} per week</small></div>
 <div className="goal-picker" role="group" aria-label="Reading goal">{[1,2,3,4,5,6,7].map(n=><button key={n} disabled={busy} aria-label={n+' '+(n===1?'day':'days')+' per week'} aria-pressed={n===(pendingGoal??prefs.goal)} onClick={async()=>{if(busy||n===prefs.goal)return;setPendingGoal(n);await pref({goal:n});setPendingGoal(null)}}>{n}</button>)}</div></div>
 <label className="market-setting"><span><b>Catalog region</b><small>Regional availability and covers for lookups</small></span><select aria-label="Catalog region" value={sanitizeMarket(prefs.market)} onChange={e=>void pref({market:sanitizeMarket(e.target.value)})}>{MARKETS.map(([code,name])=><option key={code} value={code}>{name} ({code})</option>)}</select></label>{a.library.taste&&<div className="taste-summary"><b>Your taste profile</b><small>{a.library.taste.genres.join(', ')||'No genres chosen'} · {a.library.taste.pace} pace · {a.library.taste.mood}{a.library.taste.authors.length?` · loves ${a.library.taste.authors.join(', ')}`:''}{a.library.taste.avoid.length?` · avoids ${a.library.taste.avoid.join(', ')}`:''}</small><small>Computed on this device only — never sent anywhere.</small></div>}{(['motion','haptics'] as const).map(k=><button key={k} role="switch" aria-checked={prefs[k]} className="switch-row" disabled={busy} onClick={()=>void pref({[k]:!prefs[k]})}><span>{k==='motion'?'Interface motion':'Haptic feedback'}</span><i className={'switch-track '+(prefs[k]?'on':'')}><i/></i></button>)}</div><div className="account-privacy"><a href="/privacy/index.html">Privacy and your data</a><small>7codex 0.4.0</small></div></section></div>
 {error&&!action&&<p role="alert" className="notice error">{error}</p>}
 {action&&<Dialog close={()=>{if(!busy)A(null)}}><div className="dialog-icon"><ShieldCheck/></div><h2 id="dialog-title">{{name:'Edit reader name',password:isCloud?'Reset password':'Change password',delete:'Delete your account?',import:'Import device library',conflicts:'Review conflicts'}[action]}</h2>
 {action==='conflicts'&&isCloud?<div>{a.conflictDetails.map(c=><div className="conflict" key={c.key}><b>{c.label}</b><small>{c.key}</small><div className="button-row">{[true,false].map(local=><button key={String(local)} className="secondary" onClick={()=>void task(async()=>{await resolveConflict(a.cloudId,c.key,local);await refresh()})}>{local?'Keep this device':'Use synced version'}</button>)}</div></div>)}{!a.conflictDetails.length&&<p className="notice">All conflicts resolved.</p>}</div>:<form onSubmit={e=>{e.preventDefault();void task(submit)}}>
 {action==='name'&&<label>Reader name<input required maxLength={64} value={value} onChange={e=>V(e.target.value)} autoFocus/></label>}
 {action==='password'&&(isCloud?<p className="lead">Send a recovery link to {a.email}.</p>:<><label>Current password<input required type="password" autoComplete="current-password" value={secret} onChange={e=>P(e.target.value)}/></label><label>New password<input required type="password" autoComplete="new-password" minLength={8} value={value} onChange={e=>V(e.target.value)}/></label></>)}
 {action==='import'&&<><p className="lead">Use the credentials of the device library you want to import. Existing synced entries take priority.</p><label>Device library email<input required type="email" value={value} onChange={e=>V(e.target.value)}/></label><label>Device library password<input required type="password" value={secret} onChange={e=>P(e.target.value)}/></label></>}
 {action==='delete'&&<><p className="notice error">Your books, page scans, notes and reading history will be permanently deleted. Enter {a.email} to confirm.</p><label>Confirm email<input required type="email" value={value} onChange={e=>V(e.target.value)}/></label>{!isCloud&&<label>Password<input required type="password" value={secret} onChange={e=>P(e.target.value)}/></label>}</>}
 {error&&<p role="alert" className="notice error">{error}</p>}<button disabled={busy||(action==='delete'&&value!==a.email)} className={(action==='delete'?'danger':'primary')+' full'}>{busy?'Saving…':action==='delete'?'Delete account permanently':action==='import'?'Import library':action==='password'&&isCloud?'Send reset link':'Save changes'}</button></form>}</Dialog>}</div>
}

