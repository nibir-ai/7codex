import { emptyLibrary, type Library, type Book } from "./types";
type Cipher = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
type Profile = {
  email: string;
  name: string;
  salt: Uint8Array<ArrayBuffer>;
  rev: number;
  vault: Cipher;
  iterations?: number;
};
export type Session = {
  email: string;
  name: string;
  key: CryptoKey;
  rev: number;
  library: Library;
  conflicts?: string[];
  conflictDetails?: unknown[];
  pending?: number;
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
export const generalCatalog = () => read<{id:string;books:Book[];updated:number}>("discovery","general");
export const saveGeneralCatalog = (books:Book[]) => write("discovery",s=>s.put({id:"general",books,updated:Date.now()}));
export const cachedBook = (id: string) => read<Book>("catalog", id);
export const cacheBook = (book: Book) => write("catalog", (s) => s.put(book));
const PBKDF2_ITERATIONS = 600000;
async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations = PBKDF2_ITERATIONS) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations, salt },
    material,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}
async function seal(key: CryptoKey, library: Library, aad?: string): Promise<Cipher> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    iv,
    data: await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, ...(aad ? { additionalData: new TextEncoder().encode(aad) } : {}) },
      key,
      new TextEncoder().encode(JSON.stringify(library)),
    ),
  };
}
async function unlock(profile: Profile, key: CryptoKey, aad?: string): Promise<Session> {
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: profile.vault.iv, ...(aad ? { additionalData: new TextEncoder().encode(aad) } : {}) },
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
const vaultAad = (email: string, rev: number) => `7codex-vault:${email}:${rev}`;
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
    iterations: PBKDF2_ITERATIONS,
    vault: await seal(key, library, vaultAad(email, 0)),
  };
  await write("profiles", (s) => s.add(profile));
  return remember({ email, name: profile.name, key, rev: 0, library });
}
async function openProfile(p: Profile, password: string): Promise<Session> {
  const iterations = p.iterations ?? PBKDF2_ITERATIONS;
  const key = await passwordKey(password, p.salt, iterations);
  try {
    return await unlock(p, key, vaultAad(p.email, p.rev));
  } catch {
    // Pre-AAD vaults (written before the rev binding) decrypt without AAD;
    // the next save() re-seals with AAD.
    return await unlock(p, key);
  }
}
export async function signIn(email: string, password: string) {
  const p = await read<Profile>("profiles", email.trim().toLowerCase());
  if (!p) throw new Error("Check your email and password for this device.");
  try {
    return await remember(await openProfile(p, password));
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
    if (p) {
      const key = await crypto.subtle.importKey(
        "raw",
        Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
        "AES-GCM",
        true,
        ["encrypt", "decrypt"],
      );
      try {
        return await unlock(p, key, vaultAad(p.email, p.rev));
      } catch {
        return await unlock(p, key);
      }
    }
  } catch {
    /* An expired session can be unlocked again with the password. */
  }
  signOut();
  return null;
}
export async function save(session: Session, library: Library) {
  const vault = await seal(session.key, library, vaultAad(session.email, session.rev + 1));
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

// --- Encrypted cloud sync cache -------------------------------------------------
// The IndexedDB `cloud` store holds the synced library (notes + page photos).
// It is sealed with a random per-device key kept only in sessionStorage, so the
// persisted cache is ciphertext at rest; signing out wipes the session key and
// the cached copy becomes unreadable. Plaintext rows from older builds are
// migrated lazily on first read.
const cacheKeyName = "7codex.cachekey";
type Sealed = { sealed: true; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };
const isSealed = (v: unknown): v is Sealed =>
  !!v && typeof v === "object" && "sealed" in (v as Record<string, unknown>) && (v as Record<string, unknown>).sealed === true;

async function cacheKey(): Promise<CryptoKey | null> {
  const stored = sessionStorage.getItem(cacheKeyName);
  if (!stored) return null;
  try {
    return await crypto.subtle.importKey("raw", Uint8Array.from(atob(stored), (c) => c.charCodeAt(0)), "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch { return null; }
}
async function sealCache(value: unknown): Promise<unknown> {
  const key = await cacheKey();
  if (!key) return value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { sealed: true, iv, data } as Sealed;
}
async function openCache<T>(row: unknown): Promise<T | undefined> {
  if (row === undefined) return undefined;
  if (!isSealed(row)) return row as T;
  const key = await cacheKey();
  if (!key) return undefined;
  try {
    const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: row.iv }, key, row.data);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch { return undefined; }
}
export async function getCloudCache<T>(id: string): Promise<T | undefined> {
  // Deliberately lock-free read (raw store read only): changeCloudCache calls
  // this inside its per-id lock, so routing the legacy-row migration through
  // changeCloudCache here would self-deadlock. Sealed rows store an explicit
  // `id` because the `cloud` store is keyPath:"id".
  const row = await read<unknown>('cloud', id);
  const opened = row && typeof row === "object" && typeof (row as { id?: unknown }).id === "string" && "items" in (row as object)
    ? (row as T)
    : await openCache<T>(row);
  if (row === undefined || (row && typeof row === "object" && "sealed" in (row as Record<string, unknown>))) return opened;
  // Legacy plaintext row: re-seal it now that we have read it.
  if (opened !== undefined && (await cacheKey())) {
    try {
      const sealed = await sealCache(opened);
      await write('cloud', (s) => s.put({ ...(sealed as object), id }));
    } catch { /* best effort: plaintext row is re-sealed on the next write */ }
  }
  return opened;
}
export function wipeCacheKey() {
  sessionStorage.removeItem(cacheKeyName);
}
export async function unlockCacheKey(key: CryptoKey) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  sessionStorage.setItem(cacheKeyName, btoa(String.fromCharCode(...raw)));
}
/** Create (or keep) the per-session cache key. Without one, the cloud cache
 *  cannot be sealed; callers should treat a missing key as locked. */
export async function ensureCacheKey(): Promise<void> {
  if (sessionStorage.getItem(cacheKeyName)) return;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  await unlockCacheKey(key);
}
const cacheLocks = new Map<string, Promise<unknown>>();
export async function changeCloudCache<T>(id: string, update: (prior: T | undefined) => T): Promise<void> {
  const prior = cacheLocks.get(id) ?? Promise.resolve();
  const run = prior.then(async () => {
    const row = await read<unknown>('cloud', id);
    const current = row && typeof row === "object" && "items" in (row as object) && !("sealed" in (row as Record<string, unknown>))
      ? (row as T)
      : await openCache<T>(row);
    const next = update(current);
    const sealed = await sealCache(next);
    await write('cloud', (s) => s.put({ ...(sealed as object), id }));
  });
  cacheLocks.set(id, run.catch(() => {}));
  return run;
}
export const clearCloudCache=(id:string)=>write('cloud',s=>s.delete(id))
export async function hasDeviceReader(){
 const handle=await db
 return new Promise<boolean>((ok,fail)=>{const r=handle.transaction('profiles').objectStore('profiles').count();r.onsuccess=()=>ok(r.result>0);r.onerror=()=>fail(r.error)})
}
export async function readDeviceLibrary(email:string,password:string){
 const p=await read<Profile>('profiles',email.trim().toLowerCase())
 if(!p)throw Error('Check the email and password of the library on this device.')
 try{return await openProfile(p,password)}
 catch{throw Error('Check the email and password of the library on this device.')}
}
export async function changeDevicePassword(s:Session,current:string,next:string){
 if(next.length<8)throw Error('Use a password of at least 8 characters.')
 const verified=await readDeviceLibrary(s.email,current)
 const salt=crypto.getRandomValues(new Uint8Array(16)),key=await passwordKey(next,salt),vault=await seal(key,verified.library,vaultAad(s.email,verified.rev+1))
 await write('profiles',store=>{const r=store.get(s.email);r.onsuccess=()=>{const p:Profile=r.result;if(!p||p.rev!==verified.rev){store.transaction.abort();return}store.put({...p,salt,iterations:PBKDF2_ITERATIONS,vault,rev:p.rev+1})}})
 return remember({...verified,key,rev:verified.rev+1})
}
export async function forgetDeviceAccount(s:Session,password:string){
 const checked=await readDeviceLibrary(s.email,password)
 await write('profiles',store=>{const r=store.get(s.email);r.onsuccess=()=>{if(r.result?.rev!==checked.rev){store.transaction.abort();return}store.delete(s.email)}})
 signOut()
}
