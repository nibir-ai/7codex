import {createClient, type User} from '@supabase/supabase-js'
import {Capacitor} from '@capacitor/core'
import {Browser} from '@capacitor/browser'
import {App as NativeApp} from '@capacitor/app'
import {publicKey,projectUrl} from './project'

const webRecoveryCode=!Capacitor.isNativePlatform() && location.pathname==='/auth/recovery' && new URLSearchParams(location.search).has('code')
export const cloud=createClient(projectUrl,publicKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:!Capacitor.isNativePlatform(),storageKey:'7codex.auth'}})
export const authReturn=(recovery=false)=>Capacitor.isNativePlatform()
  ? 'app.sevencodex.reader://auth/'+(recovery?'recovery':'callback')
  : location.origin+'/auth/'+(recovery?'recovery':'callback')

export async function googleLogin(){
  const native=Capacitor.isNativePlatform()
  const {data,error}=await cloud.auth.signInWithOAuth({provider:'google',options:{redirectTo:authReturn(),skipBrowserRedirect:native,queryParams:{prompt:'select_account'}}})
  if(error)throw error
  if(native && data.url)await Browser.open({url:data.url})
}

let handledUrl=''
let receivedRecoveryCode=webRecoveryCode
export const recoveryRedirect=()=>receivedRecoveryCode
export async function nativeAuthCallback(raw:string){
  const url=new URL(raw)
  if(url.protocol!=='app.sevencodex.reader:' || url.host!=='auth' || !['/callback','/recovery'].includes(url.pathname) || raw===handledUrl)return
  handledUrl=raw
  await Browser.close().catch(()=>{})
  const code=url.searchParams.get('code')
  if(!code)throw new Error(url.searchParams.get('error_description')||'Sign-in was canceled. You can try again.')
  if(url.pathname==='/recovery')sessionStorage.setItem('7codex.recovery','pending')
  const {error}=await cloud.auth.exchangeCodeForSession(code)
  if(error){sessionStorage.removeItem('7codex.recovery');throw error}
  if(url.pathname==='/recovery'){receivedRecoveryCode=true;sessionStorage.setItem('7codex.recovery','yes');window.dispatchEvent(new Event('7codex-recovery'))}
}
export async function listenForLinks(report:(err:string)=>void){
  if(!Capacitor.isNativePlatform())return
  const handle=(u:string)=>nativeAuthCallback(u).catch(e=>report(e.message))
  await NativeApp.addListener('appUrlOpen',({url})=>{void handle(url)})
  const launch=await NativeApp.getLaunchUrl()
  if(launch)await handle(launch.url)
}
export const userName=(u:User)=>String(u.user_metadata?.display_name||u.user_metadata?.full_name||u.email?.split('@')[0]||'Reader').slice(0,64)

