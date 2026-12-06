import {useState,type FormEvent} from 'react'
import {Check, Eye, EyeOff, KeyRound, LoaderCircle, Mail} from 'lucide-react';
import {cloud,googleLogin,authReturn} from './supabase'
import {signIn,signUp,type Session} from './storage'
import {message} from './types'

export type AccountMode='signup'|'login'|'device'|'device-signup'|'reset'|'recovery'
function Google(){return <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19"><path fill="#4285f4" d="M21.6 12.2c0-.7 0-1.4-.2-2H12V14h5.4a4.7 4.7 0 0 1-2 3.1v2.5h3.2c1.9-1.8 3-4.3 3-7.4Z"/><path fill="#34a853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.9-1.8-5.7-4.2H3v2.6A10 10 0 0 0 12 22Z"/><path fill="#fbbc05" d="M6.3 13.8a6 6 0 0 1 0-3.6V7.6H3a10 10 0 0 0 0 8.8z"/><path fill="#ea4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.8A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.6l3.3 2.6A6 6 0 0 1 12 6Z"/></svg>}
export function AuthForm({mode,setMode,deviceDone,recovered}:{mode:AccountMode;setMode:(m:AccountMode)=>void;deviceDone:(s:Session)=>Promise<void>;recovered:()=>void}){
 const [name,N]=useState(''),[email,E]=useState(''),[pass,P]=useState(''),[visible,V]=useState(false),[error,err]=useState(''),[busy,B]=useState(false),[sent,S]=useState(false)
 const device=mode==='device'||mode==='device-signup',creating=mode==='signup'||mode==='device-signup',reset=mode==='reset',recovery=mode==='recovery'
 const sw=(m:AccountMode)=>{err('');S(false);P('');setMode(m)}
 async function act(f:()=>Promise<void>){if(busy)return;B(true);err('');try{await f()}catch(e){err(message(e))}finally{B(false)}}
 async function submit(e:FormEvent){e.preventDefault();await act(async()=>{
   const address=email.trim()
   if(device){await deviceDone(creating?await signUp(name,address,pass):await signIn(address,pass));return}
   if(reset){const r=await cloud.auth.resetPasswordForEmail(address,{redirectTo:authReturn(true)});if(r.error)throw r.error;S(true);return}
   if(recovery){const r=await cloud.auth.updateUser({password:pass});if(r.error)throw r.error;recovered();return}
   if(creating){const r=await cloud.auth.signUp({email:address,password:pass,options:{emailRedirectTo:authReturn()}});if(r.error)throw r.error;if(!r.data.session)S(true)}
   else {const r=await cloud.auth.signInWithPassword({email:address,password:pass});if(r.error)throw r.error}
 })}
 if(sent)return <div className="auth-fields sent"><div className="large-glyph"><Mail/></div><h1>Check your inbox.</h1><p>Open the {reset?'password reset':'confirmation'} link sent to <strong>{email}</strong> on this device.</p><button className="secondary full" onClick={()=>sw('login')}>Back to log in</button></div>
 return <div className="auth-fields"><h1>{recovery?'Set a new password.':reset?'Reset your password.':device?(creating?'Create a device library.':'Unlock your library.'):(creating?'Create your account.':'Welcome back.')}</h1><p className="intro-copy">{device?'This private library is stored on this device.':reset?'We’ll send a secure link to your account email.':recovery?'Choose a password for your 7codex account.':creating?'Keep your books and notes in sync across devices.':'Log in to open your bookshelf.'}</p>
 {!device&&!reset&&!recovery&&<><button className="google full" disabled={busy} onClick={()=>act(googleLogin)}><Google/>Continue with Google</button><div className="divider"><span/>or use email<span/></div></>}
 <form onSubmit={submit}>
 {creating&&device&&<label>Reader name<input required autoComplete="given-name" maxLength={64} value={name} onChange={e=>N(e.target.value)} placeholder="Your name"/></label>}
 {!recovery&&<label>Email<input required type="email" autoComplete="username" autoCapitalize="none" maxLength={254} value={email} onChange={e=>E(e.target.value)} placeholder="you@example.com"/></label>}
 {!reset&&<label>Password<span className="password"><input required type={visible?'text':'password'} autoComplete={creating||recovery?'new-password':'current-password'} minLength={creating||recovery?8:1} maxLength={200} value={pass} onChange={e=>P(e.target.value)} placeholder={creating||recovery?'At least 8 characters':'Enter your password'}/><button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>V(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></span></label>}
 {mode==='login'&&<button type="button" className="text-button forgot" onClick={()=>sw('reset')}>Forgot password?</button>}
 {error&&<p role="alert" className="notice error">{error}</p>}
 <button disabled={busy} className="primary full">{busy?<LoaderCircle className="spin"/>:null}{recovery?'Save new password':reset?'Send reset link':creating?(device?'Create device library':'Create account'):device?'Unlock library':'Log in'}{!busy&&recovery&&<Check/>}</button></form>
 {recovery&&<button className="text-button full" disabled={busy} onClick={recovered}>Cancel password change</button>}
 {!recovery&&<div className="auth-links">{reset?<button onClick={()=>sw('login')}>Back to log in</button>:device?<><button onClick={()=>sw(creating?'device':'device-signup')}>{creating?'Unlock an existing device library':'Create a device-only library'}</button><button onClick={()=>sw('login')}>Use a synced account</button></>:<><button onClick={()=>sw(creating?'login':'signup')}>{creating?'Have an account? Log in':'New reader? Create an account'}</button><button className="muted-link" onClick={()=>sw('device')}><KeyRound/>Use a device library</button></>}</div>}</div>
}

