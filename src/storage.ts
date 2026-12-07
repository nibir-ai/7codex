import { emptyLibrary, type Library, type Book } from "./types";
type Cipher = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
type Profile = {
  email: string;
  name: string;
  salt: Uint8Array<ArrayBuffer>;
  rev: number;
  vault: Cipher;
};
export type Session = {
  email: string;
  name: string;
  key: CryptoKey;
  rev: number;
  library: Library;
};
const sessionName = "7codex.session";
const db = new Promise<IDBDatabase>((ok, fail) => {
  const open = indexedDB.open("7codex", 3);
  open.onupgradeneeded = () => {
    if (!open.result.objectStoreNames.contains("discovery")) open.result.createObjectStore("discovery",{keyPath:"id"});
    if (!open.result.objectStoreNames.contains("cloud")) open.result.createObjectStore("cloud",{keyPath:"id"});
    if (!open.result.objectStoreNames.contains("profiles")) open.result.createObjectStore("profiles", { keyPath: "email" });
    if (!open.result.objectStoreNames.contains("catalog")) open.result.createObjectStore("catalog", { keyPath: "isbn" });
  };
  open.onsuccess = () => {open.result.onversionchange = () => open.result.close(); ok(open.result)};
  open.onerror = () => fail(open.error);
});
async function read<T>(store: string, key: string): Promise<T | undefined> {
  const handle = await db;
  return new Promise((ok, fail) => {
    const req = handle.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
async function write(store: string, action: (s: IDBObjectStore) => void) {
  const handle = await db;
  await new Promise<void>((ok, fail) => {
    const tx = handle.transaction(store, "readwrite");
    tx.oncomplete = () => ok();
    tx.onabort = () =>
      fail(
        tx.error ||
          new Error(
            "Your library changed in another tab. Reopen this book and try again.",
          ),
      );
    action(tx.objectStore(store));
  });
}
export const generalCatalog = (id: string) => read<{books: Book[]; updated: number}>("discovery", id);
export const saveGeneralCatalog = (id: string, books: Book[]) =>
  write("discovery", store => store.put({id, books, updated: Date.now()}));
export const cachedBook = (id: string) => read<Book>("catalog", id);
export const cacheBook = (book: Book) => write("catalog", (s) => s.put(book));
async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}
async function seal(key: CryptoKey, library: Library): Promise<Cipher> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    iv,
    data: await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(JSON.stringify(library)),
    ),
  };
}
async function unlock(profile: Profile, key: CryptoKey): Promise<Session> {
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: profile.vault.iv },
    key,
    profile.vault.data,
  );
  return {
    email: profile.email,
    name: profile.name,
    key,
    rev: profile.rev,
    library: JSON.parse(new TextDecoder().decode(bytes)),
  };
}
async function remember(session: Session) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", session.key));
  sessionStorage.setItem(
    sessionName,
    JSON.stringify([session.email, btoa(String.fromCharCode(...raw))]),
  );
  return session;
}
export async function signUp(name: string, email: string, password: string) {
  email = email.trim().toLowerCase();
  if (!name.trim() || password.length < 8)
    throw new Error("Enter a name and a password of at least 8 characters.");
  if (await read("profiles", email))
    throw new Error("This email already has a library on this device.");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    key = await passwordKey(password, salt),
    library = emptyLibrary();
  const profile: Profile = {
    email,
    name: name.trim(),
    salt,
    rev: 0,
    vault: await seal(key, library),
  };
  await write("profiles", (s) => s.add(profile));
  return remember({ email, name: profile.name, key, rev: 0, library });
}
export async function signIn(email: string, password: string) {
  const p = await read<Profile>("profiles", email.trim().toLowerCase());
  if (!p) throw new Error("Check your email and password for this device.");
  try {
    return await remember(await unlock(p, await passwordKey(password, p.salt)));
  } catch {
    throw new Error("Check your email and password for this device.");
  }
}
export function signOut() {
  sessionStorage.removeItem(sessionName);
}
export async function restore(): Promise<Session | null> {
  const stored = sessionStorage.getItem(sessionName);
  if (!stored) return null;
  try {
    const [email, encoded] = JSON.parse(stored),
      p = await read<Profile>("profiles", email);
    if (p)
      return await unlock(
        p,
        await crypto.subtle.importKey(
          "raw",
          Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
          "AES-GCM",
          true,
          ["encrypt", "decrypt"],
        ),
      );
  } catch {
    /* An expired session can be unlocked again with the password. */
  }
  signOut();
  return null;
}
export async function save(session: Session, library: Library) {
  const vault = await seal(session.key, library);
  await write("profiles", (s) => {
    const req = s.get(session.email);
    req.onsuccess = () => {
      const p: Profile = req.result;
      if (!p || p.rev !== session.rev) {
        s.transaction.abort();
        return;
      }
      s.put({ ...p, name:library.readerName || p.name, vault, rev: p.rev + 1 });
    };
  });
  return { ...session, name: library.readerName || session.name, library, rev: session.rev + 1 };
}

export const getCloudCache=<T>(id:string)=>read<T>('cloud',id)
export async function changeCloudCache<T>(id:string,update:(prior:T|undefined)=>T):Promise<void>{
  const handle=await db
  return new Promise((resolve,reject)=>{
    const tx=handle.transaction('cloud','readwrite'),store=tx.objectStore('cloud'),request=store.get(id)
    let issue:unknown
    request.onsuccess=()=>{try{store.put(update(request.result))}catch(e){issue=e;tx.abort()}}
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(issue||tx.error||Error('Could not save the library on this device.'))
  })
}
export const clearCloudCache=(id:string)=>write('cloud',s=>s.delete(id))
export async function hasDeviceReader(){
 const handle=await db
 return new Promise<boolean>((ok,fail)=>{const r=handle.transaction('profiles').objectStore('profiles').count();r.onsuccess=()=>ok(r.result>0);r.onerror=()=>fail(r.error)})
}
export async function readDeviceLibrary(email:string,password:string){
 const p=await read<Profile>('profiles',email.trim().toLowerCase())
 if(!p)throw Error('Check the email and password of the library on this device.')
 try{return await unlock(p,await passwordKey(password,p.salt))}
 catch{throw Error('Check the email and password of the library on this device.')}
}
export async function changeDevicePassword(s:Session,current:string,next:string){
 if(next.length<8)throw Error('Use a password of at least 8 characters.')
 const verified=await readDeviceLibrary(s.email,current)
 const salt=crypto.getRandomValues(new Uint8Array(16)),key=await passwordKey(next,salt),vault=await seal(key,verified.library)
 await write('profiles',store=>{const r=store.get(s.email);r.onsuccess=()=>{const p:Profile=r.result;if(!p||p.rev!==verified.rev){store.transaction.abort();return}store.put({...p,salt,vault,rev:p.rev+1})}})
 return remember({...verified,key,rev:verified.rev+1})
}
export async function forgetDeviceAccount(s:Session,password:string){
 const checked=await readDeviceLibrary(s.email,password)
 await write('profiles',store=>{const r=store.get(s.email);r.onsuccess=()=>{if(r.result?.rev!==checked.rev){store.transaction.abort();return}store.delete(s.email)}})
 signOut()
}
