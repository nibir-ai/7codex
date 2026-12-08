import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { createHash } from "node:crypto";
function walk(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)],
  );
}
const files = walk("dist")
  .filter((f) => !f.endsWith("sw.js") && !f.endsWith("reading-room.webp"))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(f));
const urls = files.map((f) => "/" + relative("dist", f).split(sep).join("/"));
writeFileSync(
  "dist/sw.js",
  `const prefix='7codex-shell-', cache=prefix+'${hash.digest("hex").slice(0, 16)}';
self.addEventListener('install',event=>event.waitUntil(caches.open(cache).then(store=>store.addAll(${JSON.stringify(urls)}))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
function navigationPath(r){const path=new URL(r.url).pathname;for(const info of ['privacy','delete-account'])if(path==='/'+info||path==='/'+info+'/'||path==='/'+info+'/index.html')return '/'+info+'/index.html';return '/index.html'}
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;event.respondWith(caches.open(cache).then(async s=>(await s.match(r.mode==='navigate'?navigationPath(r):r,{ignoreVary:true}))||fetch(r)))});
`,
);
