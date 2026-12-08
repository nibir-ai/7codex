import {test,expect,type Page} from '@playwright/test'
import {barcode} from './ean.mjs'
import {readFile} from 'node:fs/promises'
const title='The Creative Act',id='9780593652886'
const get=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const close=async(p:Page)=>{const d=p.getByRole('dialog');if(await d.count()){await d.getByRole('button',{name:'Close dialog'}).click().catch(()=>{});await d.waitFor({state:'hidden',timeout:3000}).catch(()=>{})}}
function testISBN(index:number) {
 const stem='978'+String(100000000+index),sum=[...stem].reduce((total,digit,i)=>total+(i%2?3:1)*Number(digit),0);
 return stem+String((10-sum%10)%10);
}
test.beforeEach(async({page})=>{
 await page.route("**/functions/v1/book-lookup",route=>{
   const body=route.request().postDataJSON();
   if(body.action!=="search")return route.fallback();
   const books=Array.from({length:16},(_,i)=>({isbn:testISBN(500+i),title:"Catalog edition "+(i+1),author:"Catalog author",genre:"Science fiction",source:"Google Books",summary:"An expedition sets out to explore a distant star system."}));
   return route.fulfill({json:{books}});
 });
});
async function localReader(p:Page){
 await p.goto('/');await get(p,'Start scanning — no account needed').click()
 await p.getByRole('textbox',{name:'Reader name',exact:true}).fill('Ada');await p.getByLabel('Email',{exact:true}).fill('reader@example.test');await p.getByLabel('Password',{exact:true}).fill('library-test-2026')
 await get(p,'Create device library').click()
 // New accounts see the skippable taste questionnaire before entering.
 await get(p,'Skip — decide later in Account').click().catch(()=>{});
 await expect(p.getByRole('heading',{name:'Reading desk.'})).toBeVisible()
}
async function scan(p:Page,code:string){await get(p,'Scan ISBN').click();await get(p,'Type ISBN').click();await p.getByLabel('ISBN',{exact:true}).fill(code);await get(p,'Find book').click()}
async function saveOwned(p:Page){await p.getByRole('dialog').getByRole('button',{name:/I own it/}).click();await p.getByRole('dialog').getByRole('button',{name:/Add to my shelf|Save as owned/}).click();await p.waitForTimeout(350)}
async function saveWishlist(p:Page){await p.getByRole('dialog').locator('.decision-btn.want').click();await p.getByRole('dialog').getByRole('button',{name:/Add to wishlist/}).click();await p.waitForTimeout(350)}
async function closeScan(p:Page){const d=p.getByRole('dialog').first();if(await d.count()){const b=d.getByRole('button',{name:'Close dialog'});await b.waitFor({state:'visible',timeout:3000}).then(()=>b.click()).catch(()=>{});await p.waitForTimeout(400)}}
async function moreDetails(p:Page){await p.getByRole('dialog').getByRole('button',{name:/More details/}).click()}
async function nav(p:Page,name:string){const mobile=p.getByRole('navigation',{name:'Mobile navigation'}).getByRole('button',{name:new RegExp(name)});const hit=await mobile.first().waitFor({state:'visible',timeout:1500}).then(()=>true).catch(()=>false);if(hit){await mobile.first().click()}else{await p.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:new RegExp(name)}).first().click()}}
test("a wishlist-only desk remembers recommendations and purchases keep the same edition", async ({page:p}) => {
  await localReader(p);
  for (const [code,priority,reason] of [[id,5,"Recommended by Meera"],["9780375704024",2,"For the train"]] as const) {
    await scan(p,code);await p.locator('.decision-btn.want').click();await moreDetails(p);
    await p.getByRole("slider").fill(String(priority));await p.getByRole("textbox",{name:"Why I saved this book"}).fill(reason);
    await p.getByRole('dialog').getByRole('button',{name:/Add to my library|Save changes/}).click();await p.waitForTimeout(350);await closeScan(p);
  }
  await expect(p.locator(".current-card h2")).toHaveText(title);
  await p.locator(".current-card").getByRole("button",{name:"Wishlist",exact:true}).click();
  await expect(get(p,"Sort library")).toContainText("Purchase priority");
  await expect(p.locator(".book-card h3").first()).toHaveText(title);
  await get(p,"Sort library").click();await get(p,"Title A–Z").click();
  await expect(p.locator(".book-card h3").first()).toHaveText("Norwegian Wood");
  await get(p,"Mark "+title+" as owned").click();await expect(p.locator(".book-card")).toHaveCount(1);
  await get(p,"Owned").click();await p.getByRole("searchbox",{name:"Search your library"}).fill("Meera");
  await get(p,"Open "+title).click();await expect(p.locator(".verdict-banner")).toContainText("You already own");
  await moreDetails(p);await expect(p.getByRole("textbox",{name:"Why I saved this book"})).toHaveValue("Recommended by Meera");
  await close(p);await scan(p,id);await expect(p.locator(".verdict-banner")).toContainText("You already own");await closeScan(p);
  await nav(p,"Notebook");await nav(p,"Library");
  await expect(get(p,"Owned")).toHaveAttribute("aria-pressed","true");
  await expect(p.getByRole("searchbox",{name:"Search your library"})).toHaveValue("Meera");
});

test("borrowed books keep independent bookmarks and resume in recent reading order", async ({page:p}) => {
  await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);
  await scan(p,"9780441172719");
  await saveOwned(p);await closeScan(p);
  await expect(p.locator(".current-card h2")).toHaveText("Dune");
  await get(p,"Switch book").click();await p.getByLabel("Filter books").fill("Rick");await p.locator(".search-results button").click();
  await get(p,"Update page").click();await p.getByLabel("Current page").fill("21");
  await get(p,"Save bookmark").click();await expect(p.getByText("Page 21",{exact:true})).toBeVisible();
  await p.reload();await expect(p.locator(".current-card h2")).toHaveText(title,{timeout:15000});
  await get(p,"Switch book").click();await p.getByLabel("Filter books").fill("Frank");await p.locator(".search-results button").click();
  await get(p,"Update page").click();await p.getByLabel("Total pages").fill("100");await p.getByLabel("Current page").fill("100");
  await get(p,"Save bookmark").click();await expect(p.getByText("1 day streak")).toBeVisible();
  await nav(p,"Library");await get(p,"Finished").click();await expect(get(p,"Open Dune")).toBeVisible();
  await get(p,"Owned").click();await expect(get(p,"Open Dune")).toBeVisible();
  await get(p,"Open Dune").click();
  await moreDetails(p);await expect(p.getByRole("dialog").getByRole("button",{name:"Finished",exact:true})).toHaveAttribute("aria-pressed","true");
});

test("the notebook reopens the exact page and keeps an unfinished note while navigating", async ({page:p}) => {
  await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);
  await nav(p,"Notebook");await get(p,"New note").click();
  await p.getByRole("textbox",{name:"New note"}).fill("A passage from the train");
  await p.getByLabel("Note page number").fill("42");await get(p,"Save note").click();
  await p.getByRole("textbox",{name:"New note"}).fill("A different train leaves at 8:42");
  await p.getByLabel("Note page number").fill("57");await get(p,"Save note").click();
  await p.getByRole("textbox",{name:"New note"}).fill("Still thinking");await close(p);
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.getByRole("searchbox",{name:"Search notebook"}).fill("train page 42");await expect(p.locator(".notebook-note")).toHaveCount(1);
  await p.locator(".notebook-note").click();await expect(p.locator(".note")).toHaveCount(1);
  await expect(p.locator(".note")).toContainText("Page 42");await expect(p.locator(".note")).not.toContainText("different");
  await get(p,"Edit note").click();await p.getByLabel("Note page number").fill("43");await get(p,"Save edited note").click();
  await expect(p.locator(".note")).toContainText("Page 43");await get(p,"All notes").click();
  await expect(p.getByRole("textbox",{name:"New note"})).toHaveValue("Still thinking");
  await close(p);await expect(p.getByRole("heading",{name:"No matching notes"})).toBeVisible();
  await get(p,"Open account").click();await p.getByRole("button",{name:/^Back up library/}).click();
  const exported=p.waitForEvent("download");await get(p,"Save backup").click();
  const rows=(await readFile((await (await exported).path())!,"utf8")).trim().split("\n").map(row=>JSON.parse(row));
  expect(rows.filter(row=>row.type==="note").map(row=>row.value.page).sort()).toEqual([43,57]);
  expect(rows.some(row=>row.value?.text==="Still thinking")).toBe(false);
});

test("book search uses live editions, caches repeated queries, and opens a pasted ISBN without the camera", async ({page:p,context}) => {
  await localReader(p);let hits=0;
  await p.route("**/functions/v1/book-lookup",async route=>{
    if(route.request().postDataJSON().query!=="Piranesi")return route.fallback();
    hits++;await route.fulfill({json:{books:[
      {title:"Piranesi",isbn:"9781526622419",author:"Susanna Clarke",source:"Google Books"},{title:"Duplicate",isbn:"9781526622419"},{title:"Unidentified edition"}
    ]}});
  });
  await get(p,"Search books").click();const query=p.getByRole("searchbox",{name:"Title, author or ISBN"});
  await query.fill("Piranesi");expect(hits).toBe(0);
  await expect(p.locator(".finder-group .search-results button")).toHaveCount(1);
  await p.locator(".finder-group .search-results button").click();
  await expect(p.getByRole("heading",{name:"Piranesi"})).toBeVisible();await close(p);
  await expect(query).toHaveValue("Piranesi");await expect(p.locator(".search-results button")).toHaveCount(1);expect(hits).toBe(1);
  await query.fill("ISBN-10: 0-441-17271-7");await query.press("Enter");
  await expect(p.getByRole("heading",{name:"Dune"})).toBeVisible();await close(p);
  await p.route("**/functions/v1/book-lookup",r=>r.fulfill({json:{isbn:"9780306406157",title:"Another edition",summary:"Catalog summary",editionStatus:"CONFIRMED"}}));
  await query.fill("0-306-40615-2");await get(p,"Open this ISBN").click();await expect(p.getByText("Catalog summary")).toBeVisible();
  await close(p);await context.setOffline(true);await query.fill("Some Other Title");
  await expect(p.getByRole("alert")).toContainText("offline");
});

test("new catalog results keep a visible local book under the reader’s finger",async({page:p})=>{
  await localReader(p);await p.setViewportSize({width:390,height:760});
  let release!:()=>void;
  const waiting=new Promise<void>(done=>{release=done;});
  await p.route("**/functions/v1/book-lookup",async route=>{
    if(route.request().postDataJSON().query==="Atomic")await waiting;
    return route.fallback();
  });
  await get(p,"Search books").click();
  await p.getByRole("searchbox",{name:"Title, author or ISBN"}).fill("Atomic");
  const local=p.locator('[data-result-isbn="9780735211292"]');
  await expect(p.getByText("Searching catalog…")).toBeVisible();
  const before=await local.boundingBox();expect(before).toBeTruthy();
  release();await expect(p.getByRole("heading",{name:"Catalog results"})).toBeVisible();
  const after=await local.boundingBox();expect(after!.y).toBeCloseTo(before!.y,0);
  await p.mouse.click(before!.x+before!.width/2,before!.y+before!.height/2);
  await expect(p.getByRole("heading",{name:"Atomic Habits"})).toBeVisible();
});

test("Back walks from details to the same search position and then to the library",async({page:p})=>{
  await localReader(p);await p.setViewportSize({width:390,height:690});
  await p.getByRole("navigation",{name:"Mobile navigation"}).getByRole("button",{name:"Library",exact:true}).click();
  await get(p,"Search books").click();
  const results=p.getByRole("dialog",{name:"Find a book"});
  const last=results.locator("[data-result-isbn]").last();await last.scrollIntoViewIfNeeded();
  const top=await results.evaluate(el=>el.scrollTop);expect(top).toBeGreaterThan(50);
  await last.click();await expect(p.getByRole("dialog",{name:"Catalog edition 16"})).toBeVisible();
  await p.goBack();await expect(results).toBeVisible();await p.goForward();await expect(p.getByRole("dialog",{name:"Catalog edition 16"})).toBeVisible();await p.goBack();await expect(results).toBeVisible();await expect.poll(()=>results.evaluate(el=>el.scrollTop)).toBeCloseTo(top,0);
  const search=results.getByRole("searchbox");await search.fill("dune");await results.locator("[data-result-isbn]").click();
  await get(p,"Search results").click();await expect(search).toHaveValue("dune");
  await p.goBack();await expect(p.getByRole("dialog")).toHaveCount(0);await expect(p.getByRole("heading",{name:"Library."})).toBeVisible();
});

test("reading log switches covers by gesture, keyboard and prominent search without changing the day",async({page:p},info)=>{
  await localReader(p);
  const ids=[id,"9780375704024","9780441172719","9780735211292","9780141439518"];
  for(const code of ids){await scan(p,code);await saveOwned(p);await closeScan(p)}
  await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:"reduce"});
  await p.getByRole("navigation",{name:"Mobile navigation"}).getByRole("button",{name:"Activity",exact:true}).click();
  await get(p,"Log reading").click();const dlg=p.getByRole("dialog",{name:"Reading log"});
  const lane=dlg.getByRole("region",{name:"Book selection"}),chosen=()=>dlg.locator(".log-card[aria-hidden=false] h3");
  await expect(chosen()).toHaveText("Atomic Habits");
  const rect=(await lane.boundingBox())!;await p.mouse.move(rect.x+rect.width-24,rect.y+50);await p.mouse.down();
  await p.mouse.move(rect.x+26,rect.y+50,{steps:8});await p.mouse.up();
  await expect(chosen()).toHaveText("Dune");await lane.focus();await p.keyboard.press("ArrowRight");await expect(chosen()).toHaveText("Norwegian Wood");
  await lane.focus();await p.keyboard.press("ArrowLeft");await expect(chosen()).toHaveText("Dune");
  await get(p,"Search your books").click();await p.getByLabel("Filter books").fill("Austen");await p.locator(".search-results button").click();
  await expect(chosen()).toHaveText("Pride and Prejudice");
  await p.screenshot({path:info.outputPath("reading-log-cards.png"),animations:"disabled"});
  await dlg.getByRole("button",{name:"Log reading",exact:true}).click();
  await expect(p.locator(".reading-history")).toContainText("Pride and Prejudice");
  await expect(p.locator(".reading-history")).not.toContainText("Atomic Habits");
});

test("137-book library search, private recommendations and scan match threshold", async ({page:p,context})=>{
  await localReader(p);
  const records=Array.from({length:137},(_,i)=>({isbn:testISBN(i+1),title:"Field notes "+(i+1),author:i<3?"Frank Herbert":"Author "+(i+1),
    genre:"Science fiction",summary:"A desert expedition on a faraway planet.",owned:true,status:i<2?"Finished":"Unread",want:false,priority:0,added:100+i}));
  await get(p,"Open account").click();await p.getByRole("button",{name:/^Restore from backup/}).click();
  const rows=[{format:"7codex-library",version:1},...records.map(value=>({type:"book",value})),{type:"end",books:137,notes:0,days:0}];
  await p.getByLabel("Library backup file").setInputFiles({name:"library.7codex",mimeType:"application/octet-stream",buffer:Buffer.from(rows.map(v=>JSON.stringify(v)).join("\n")+"\n")});
  await get(p,"Import backup").click();await nav(p,"Reading desk");
  await expect(get(p,"For you")).toHaveCount(0);
  await scan(p,"9780441172719");await expect(p.locator(".verdict-banner")).toBeVisible();await closeScan(p);
  await nav(p,"Activity");await get(p,"Log reading").click();
  const opener=p.getByRole("dialog").getByRole("button",{name:/Search your books/});
  await expect(opener).toContainText("137");await opener.click();
  await p.getByLabel("Filter books").fill("Field notes 3");
  await p.locator(".search-results button").filter({has:p.getByText("Field notes 3",{exact:true})}).click();
  await p.getByRole("dialog").getByRole("button",{name:"Log reading",exact:true}).click();
  await get(p,"Log reading").click();await opener.click();await p.getByLabel("Filter books").fill(testISBN(137));
  await expect(p.locator(".search-results button")).toHaveCount(1);await p.locator(".search-results button").click();
  await expect(p.locator(".log-card[aria-hidden=false] h3")).toHaveText("Field notes 137");await close(p);
  await context.setOffline(true);await scan(p,"9780441172719");
  await expect(p.locator(".verdict-banner")).toContainText("Frank Herbert");
  await closeScan(p);await nav(p,"Library");await get(p,"For you").click();
  await expect(p.getByRole("dialog")).toContainText("Based on 3 books");await expect(p.getByRole("dialog")).toContainText("Books to discover");
});

test("bookmark, searchable notes, edits and a portable backup round-trip",async({page:p})=>{
 await localReader(p);await scan(p,id);
 await moreDetails(p);
 await p.locator(".progress-fields summary").first().click();
 await p.getByLabel("Total pages",{exact:true}).fill("400");
 await p.getByLabel("Current page",{exact:true}).fill("38");
 await p.getByRole('dialog').getByRole('button',{name:/Add to my library|Save changes/}).click();await closeScan(p);
 await expect(p.getByText("Page 38 of 400")).toBeVisible();
 await get(p,"Logged today").click();await get(p,"Remove reading log").click();
 await get(p,"Log reading").click();await expect(p.getByText("1 day streak")).toBeVisible();
 await p.locator('.current-card h2').getByRole('button',{name:title}).click();await moreDetails(p);await p.getByRole('dialog').getByRole('button',{name:/Notes \(0\)/}).click();
 await p.getByLabel("New note").fill("Marginalia");await p.locator("input[type=file]").setInputFiles("public/icons/192.png");
 await get(p,"Save note").click();await p.getByLabel("New note").fill("Next idea");await get(p,"Edit note").click();await p.getByRole("textbox",{name:"Edit note",exact:true}).fill("Margin revised ✨");
 await get(p,"Save edited note").click();await expect(p.locator(".note")).toHaveCount(1);
 await expect(p.getByLabel("New note")).toHaveValue("Next idea");
 await expect(p.locator(".note img")).toBeVisible();await close(p);
 await nav(p,"Notebook");await p.getByRole("searchbox",{name:"Search notebook"}).fill("revised");await expect(p.getByText("Margin revised ✨")).toBeVisible();
 await p.getByRole("searchbox",{name:"Search notebook"}).fill("unmatched");await expect(p.getByRole("heading",{name:"No matching notes"})).toBeVisible();
 await nav(p,"Library");await p.getByRole("searchbox",{name:"Search your library"}).fill("Rick");await expect(get(p,"Open "+title)).toBeVisible();
 await get(p,"Open account").click();await p.getByRole("button",{name:/^Back up library/}).click();
 const fetchFile=p.waitForEvent("download");await get(p,"Save backup").click();
 const result=await fetchFile, buffer=await readFile((await result.path())!);
 const rows=buffer.toString("utf8").trim().split("\n").map(line=>JSON.parse(line));
 expect(rows[0]).toEqual({format:"7codex-library",version:1});expect(rows.at(-1)).toEqual({type:"end",books:1,notes:1,days:1});
 expect(rows.find(r=>r.type==="note").value.photo).toContain("data:image/jpeg;base64,");
 await nav(p,"Library");await get(p,"Open "+title).click();await moreDetails(p);await get(p,"Notes (1)").click();await get(p,"Delete note").click();await get(p,"Keep note").click();
 await get(p,"Delete note").click();await get(p,"Confirm delete").click();await expect(p.locator(".note")).toHaveCount(0);await close(p);
 await get(p,"Open account").click();await p.getByRole("button",{name:/^Restore from backup/}).click();
 const upload=(data:Buffer)=>p.getByLabel("Library backup file").setInputFiles({name:"reading.7codex",mimeType:"application/octet-stream",buffer:data});
 await upload(buffer.subarray(0,buffer.lastIndexOf('{"type":"end"')));await expect(p.getByRole("alert")).toContainText("complete 7codex");
 await upload(buffer);await expect(p.getByText("0 new books · 1 new notes · 0 new reading logs")).toBeVisible();await get(p,"Import backup").click();
 await p.getByRole("button",{name:/^Restore from backup/}).click();await upload(buffer);await expect(get(p,"Import backup")).toBeDisabled();await close(p);
 await nav(p,"Notebook");await p.getByRole("searchbox",{name:"Search notebook"}).fill("revised");await expect(p.getByAltText("Saved book page")).toBeVisible();
});

test("public privacy and deletion entry points work offline and require explicit confirmation",async({page:p,context})=>{
 await localReader(p);await p.evaluate(async()=>{await navigator.serviceWorker.ready;});await context.setOffline(true);
 await get(p,"Open account").click();await p.getByRole("link",{name:"Privacy and your data"}).click();
 await expect(p.getByRole("heading",{name:"Privacy and your library"})).toBeVisible();
 await p.getByRole("link",{name:"Account deletion options"}).click();await p.getByRole("link",{name:"Continue to account deletion"}).click();
 await expect(p.getByRole("dialog",{name:"Delete your account?"})).toBeVisible();
 await expect(get(p,"Delete account permanently")).toBeDisabled();await close(p);await expect(p.locator(".identity-card h2")).toHaveText("Ada");
});
test("quick setup and quiet navigation respect the haptics switch", async ({page}) => {
  await page.addInitScript(() => {
    (window as any).pulses = [];
    Object.defineProperty(navigator, "vibrate", {value: (duration: number) => {
      (window as any).pulses.push(duration);
      return true;
    }});
  });
  await page.goto("/");
  await get(page,"Start scanning — no account needed").click();
  await expect(page.getByRole("heading",{name:"Create a device library."})).toBeVisible();
  await localReader(page);
  await nav(page,"Library");
  await get(page,"Wishlist").click();
  await get(page,"Open account").click();
  const feedback = page.getByRole("switch",{name:"Haptic feedback"});
  await feedback.click();
  await expect(feedback).toHaveAttribute("aria-checked","false");
  await scan(page,id);
  await saveOwned(page);
  expect(await page.evaluate(()=>(window as any).pulses)).toEqual([]);
  await feedback.click();
  await expect(feedback).toHaveAttribute("aria-checked","true");
  await scan(page,"9780375704024");
  await saveOwned(page);
  await expect.poll(()=>page.evaluate(()=>(window as any).pulses)).toEqual([5]);
});

test("browser camera requests continuous focus and meters a tap on supported hardware", async ({page}) => {
  await page.addInitScript(() => {
    (window as any).focusRequests = [];
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value: async () => {
      const c = document.createElement("canvas");
      c.width = 640; c.height = 360;
      const stream = c.captureStream(8), track = stream.getVideoTracks()[0];
      Object.defineProperty(track,"getCapabilities",{value:()=>({focusMode:["continuous","single-shot"],pointsOfInterest:[]})});
      Object.defineProperty(track,"applyConstraints",{value: async (request: any) => { (window as any).focusRequests.push(request.advanced[0]); }});
      const ctx = c.getContext("2d")!;
      const timer = setInterval(()=>{ if (!stream.active) clearInterval(timer); else ctx.fillRect(0,0,640,360); },90);
      return stream;
    }});
  });
  await localReader(page);
  await get(page,"Scan ISBN").click();
  await expect(page.getByText("Tap the barcode to focus.")).toBeVisible();
  await page.locator(".camera-view").click();
  await expect.poll(()=>page.evaluate(()=>(window as any).focusRequests.map((r:any)=>r.focusMode))).toEqual(["continuous","single-shot","continuous"]);
  const point = await page.evaluate(()=>(window as any).focusRequests[1].pointsOfInterest[0]);
  expect(point.x).toBeCloseTo(.5,1);
  expect(point.y).toBeCloseTo(.5,1);
});
test('ownership, log, wishlist, photographed notes, encrypted offline reload and account access',async({page:p,context})=>{
 await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p)
 await get(p,'Log reading').click();await expect(p.getByText('1 day streak')).toBeVisible()
 await p.locator('.current-card h2').getByRole('button',{name:title}).click();await moreDetails(p);await get(p,'Notes (0)').click();await p.getByLabel('New note').fill('Remember this page ');await get(p,'Choose an emoji').click();await get(p,'✨').click();await p.locator('input[type=file]').setInputFiles('public/icons/192.png');await get(p,'Save note').click();await expect(p.locator('.note p')).toHaveText('Remember this page ✨');await close(p)
 await scan(p,'9780375704024');await p.locator('.decision-btn.want').click();await moreDetails(p);await p.getByRole('slider').fill('5');await p.getByRole('dialog').getByRole('button',{name:/Add to my library|Save changes/}).click();await p.waitForTimeout(350);await closeScan(p)
 await nav(p,'Library');await get(p,'Wishlist').click();await expect(p.locator('.genre')).toHaveText('Wishlist · 5/5')
 await nav(p,'Notebook');await expect(p.getByAltText('Saved book page')).toBeVisible()
 await p.evaluate(async()=>{await navigator.serviceWorker.ready;const reg=(await navigator.serviceWorker.getRegistrations())[0];if(reg&&!reg.active){await new Promise<void>(r=>{const t=setTimeout(r,3000);reg.addEventListener?.('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(t);r()}})})})}});await context.setOffline(true);await p.reload();await expect(p.getByText('Remember this page ✨')).toBeVisible()
 await get(p,'Open account').click();await get(p,'Edit name').click();await p.getByRole('textbox',{name:'Reader name',exact:true}).fill('New name');await get(p,'Save changes').click();await expect(p.locator('.identity-card h2')).toHaveText('New name')
 await p.getByRole('button',{name:/^Log out/}).click();await expect(p.getByRole('heading',{name:'Welcome back.'})).toBeVisible();await get(p,'Use a device library').click()
 await p.getByLabel('Email',{exact:true}).fill('reader@example.test');await p.getByLabel('Password',{exact:true}).fill('wrong-password');await get(p,'Unlock library').click();await expect(p.getByRole('alert')).toContainText('Check your email')
 await p.getByLabel('Password',{exact:true}).fill('library-test-2026');await get(p,'Unlock library').click();await nav(p,'Notebook');await expect(p.getByText('Remember this page ✨')).toBeVisible()
})
test("camera pipeline reads a streamed barcode and stops the tracks", async ({
  page: p,
}) => {
  await p.addInitScript((pattern) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const ctx = canvas.getContext("2d")!;
        const draw = () => {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, 640, 360);
          ctx.fillStyle = "black";
          [...pattern].forEach((c, i) => {
            if (c === "1") ctx.fillRect(80 + i * 4, 60, 4, 220);
          });
        };
        draw();
        const feed = canvas.captureStream(15);
        (window as any).testFeed = feed;
        const t = setInterval(() => {
          if (feed.active) draw();
          else clearInterval(t);
        }, 60);
        return feed;
      },
    });
  }, barcode(id));
  await localReader(p);
  await get(p, "Scan ISBN").click();
  await expect(
    p.getByRole("dialog").getByRole("heading", { name: title }),
  ).toBeVisible();
  expect(
    await p.evaluate(() => (window as any).testFeed.getTracks()[0].readyState),
  ).toBe("ended");
});
test("barcode photo, invalid ISBN, uncached metadata and manual fallback", async ({
  page: p,
}) => {
  await localReader(p);
  await p.route("**/functions/v1/book-lookup", r=>r.fulfill({json:{editionStatus:"UNCONFIRMED"}}));
  await scan(p, "12345");
  await expect(p.getByRole("dialog").getByRole("status")).toContainText("valid");
  await get(p, "Camera").click();
  const png = await p.evaluate((pattern) => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 320;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 600, 320);
    ctx.fillStyle = "black";
    [...pattern].forEach((x, i) => {
      if (x === "1") ctx.fillRect(i * 4 + 30, 50, 4, 200);
    });
    return c.toDataURL().split(",")[1];
  }, barcode(id));
  await p.locator("input[type=file]").setInputFiles({
    name: "book.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(
    p.getByRole("dialog").getByRole("heading", { name: title }),
  ).toBeVisible();
  await close(p);
  let hits = 0;
  await p.route("https://itunes.apple.com/**", (r) => {
    hits++;
    return r.fulfill({
      json: {
        results: [
          {
            kind: "ebook",
            trackName: "A catalog edition",
            artistName: "A writer",
            description: "<b>A summary.</b>",
          },
        ],
      },
    });
  });
  await scan(p, "9780306406157");
  await expect(p.getByText("A summary.")).toBeVisible();
  await close(p);
  await scan(p, "0-306-40615-2");
  await expect(p.getByText("A summary.")).toBeVisible();
  expect(hits).toBe(1);
  await close(p);
  await p.unroute("https://itunes.apple.com/**");
  await p.route("https://itunes.apple.com/**", (r) =>
    r.fulfill({ json: { results: [] } }),
  );
  await p.route("https://openlibrary.org/**", (r) => r.fulfill({ json: {} }));
  await scan(p, "9780804429573");
  await p.getByLabel("Book title").fill("My edition");
  await p.getByLabel("Author", { exact: true }).fill("My author");
  await get(p, "Continue").click();
  await expect(p.getByRole("heading", { name: "My edition" })).toBeVisible();
});

// --- Mocked Supabase sync harness -------------------------------------------
// Intercepts the real REST surface the client uses (auth getSession/user,
// codex_items pull, codex_write_item RPC) with an in-memory store keyed by
// entity, mirroring the SQL revision/conflict semantics. Lets the suite
// prove push, pull, conflict surfacing, and resolution without a backend.
const SYNC_USER = { id: "11111111-1111-4111-8111-111111111111", email: "sync@example.test", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: { full_name: "Sync Reader" } };
async function mockSupabase(page: Page, store: { rows: Record<string, { entity: string; value: unknown; revision: number }>; seq: number; writes: Array<{ item: string; previous: number }>; conflictNext?: boolean }) {
  const session = { access_token: "test-access-token", refresh_token: "r", expires_in: 3600, token_type: "bearer", user: SYNC_USER };
  await page.route("**/auth/v1/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes("/token") && method === "POST") {
      const body = route.request().postDataJSON() as { email?: string };
      if (body.email && body.email !== SYNC_USER.email) return route.fulfill({ status: 400, json: { code: 400, error_description: "Invalid login credentials", msg: "Invalid login credentials" } });
      return route.fulfill({ json: { ...session, user: SYNC_USER } });
    }
    if (url.includes("/signup")) return route.fulfill({ json: { user: SYNC_USER, session } });
    if (url.includes("/user")) return route.fulfill({ json: SYNC_USER });
    if (url.includes("/logout")) return route.fulfill({ status: 204, body: "" });
    return route.fulfill({ json: {} });
  });
  await page.route("**/rest/v1/codex_items*", async (route) => {
    const url = new URL(route.request().url());
    const after = Number(url.searchParams.get("revision")?.replace(/^gt\./, "") ?? 0);
    const rows = Object.values(store.rows).filter((r) => r.revision > after).sort((a, b) => a.revision - b.revision).slice(0, 25);
    return route.fulfill({ json: rows });
  });
  await page.route("**/rest/v1/rpc/codex_write_item", async (route) => {
    const body = route.request().postDataJSON() as { item: string; previous: number; content: unknown };
    store.writes.push({ item: body.item, previous: body.previous });
    const existing = store.rows[body.item];
    if (store.conflictNext) { store.conflictNext = false; return route.fulfill({ json: { revision: existing?.revision ?? ++store.seq, conflict: true, value: existing?.value ?? null } }); }
    if (existing && existing.revision !== body.previous) return route.fulfill({ json: { revision: existing.revision, conflict: true, value: existing.value } });
    const revision = ++store.seq;
    store.rows[body.item] = { entity: body.item, value: body.content, revision };
    return route.fulfill({ json: { revision, conflict: false } });
  });
}
async function syncedReader(page: Page, store: Parameters<typeof mockSupabase>[1]) {
  await mockSupabase(page, store);
  await page.goto('/');
  await get(page, 'Start scanning — no account needed').click();
  await get(page, 'Use a synced account').click();
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(SYNC_USER.email);
  await page.getByLabel('Password', { exact: true }).fill('sync-pass-2026');
  await get(page, 'Log in').click();
  await expect(page.getByRole('heading', { name: 'Reading desk.' })).toBeVisible();
}
test('sync pushes edits, pulls remote rows, and surfaces conflicts by title', async ({ page: p }) => {
  const store = { rows: {} as Record<string, { entity: string; value: unknown; revision: number }>, seq: 0, writes: [] as Array<{ item: string; previous: number }> };
  await syncedReader(p, store);
  await scan(p, id); await saveOwned(p); await closeScan(p);
  await expect.poll(() => store.writes.length).toBeGreaterThan(0);
  expect(Object.keys(store.rows).some((k) => k.startsWith("book:"))).toBe(true);
  // Remote edit arrives on next pull (simulating another device).
  store.rows["book:9780441172719"] = { entity: "book:9780441172719", value: { isbn: "9780441172719", title: "Dune", author: "Frank Herbert", summary: "", owned: true, want: false, priority: 0, status: "Reading", currentPage: 42, added: Date.now() - 1000 }, revision: ++store.seq };
  await p.reload();
  await expect(p.getByRole('heading', { name: 'Reading desk.' })).toBeVisible();
  await nav(p, 'Library'); await expect(get(p, 'Open Dune')).toBeVisible();
  // Create a genuine conflict through the real paths: stage a local edit,
  // then have the "other device" write the same book before our push runs.
  // stageLibrary blocks editing an already-conflicted item, so the local
  // change must be staged first, then the server revision moved underneath.
  const creative = store.rows["book:9780593652886"]!;
  const localTitle = (creative.value as { title: string }).title;
  await nav(p, 'Library'); await get(p, 'Open ' + title).click();
  await moreDetails(p);await p.getByRole('dialog').getByRole('button', { name: 'Finished', exact: true }).click();await p.locator('.progress-fields summary').first().click();await p.getByLabel('Current page',{exact:true}).fill('120');await get(p,'Save changes').click();await closeScan(p);
  // Other device wins the race: bump server revision + rename before push lands.
  creative.revision = ++store.seq;
  (creative.value as { title: string }).title = "The Creative Act (Remote)";
  await p.getByRole('button', { name: 'Open account' }).click();
  await expect(p.getByRole('button', { name: /Review conflicts/ })).toBeVisible({ timeout: 20000 });
  await p.getByRole('button', { name: /Review conflicts/ }).click();
  await expect(p.getByRole('dialog')).toContainText("Creative Act");
  await p.getByRole('button', { name: 'Keep this device' }).first().click();
  await expect(p.getByText(/All conflicts resolved/)).toBeVisible({ timeout: 10000 });
  expect(localTitle).toBe(title);
});
test('first launch, reduced motion, clean onboarding and taste setup',async({page:p},info)=>{
 await p.emulateMedia({reducedMotion:'reduce'});await p.goto('/');await expect(get(p,'Start scanning — no account needed')).toBeVisible();await p.evaluate(()=>document.fonts.ready)
 await p.screenshot({path:info.outputPath('first-launch.png'),animations:'disabled'});await p.setViewportSize({width:390,height:844})
 await expect(p.getByText('Know before you buy.')).toBeVisible()
 await get(p,'Start scanning — no account needed').click()
 await p.getByRole('textbox',{name:'Reader name',exact:true}).fill('Mira');await p.getByLabel('Email',{exact:true}).fill('mira@example.test');await p.getByLabel('Password',{exact:true}).fill('device-pass-888');await get(p,'Create device library').click()
 await expect(p.getByText(/What do you love reading/)).toBeVisible()
 await p.getByRole('button',{name:/Science fiction/}).click()
 await get(p,'Tune my shelf').click()
 await expect(p.getByRole('heading',{name:'Reading desk.'})).toBeVisible()
 const dock=p.getByRole('navigation',{name:'Mobile navigation'});await dock.getByRole('button',{name:'Library'}).click();await expect(p.getByRole('heading',{name:'Library.'})).toBeVisible()
 expect(await p.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
})
test('status change, unowned books, removal and a separate reader library',async({page:p})=>{
 await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);await nav(p,'Library');await get(p,'Open '+title).click();await moreDetails(p);await p.getByRole('dialog').getByRole('button',{name:'Finished',exact:true}).click();await get(p,'Save changes').click();await closeScan(p);await expect(p.locator('.genre')).toHaveText(/Finished/)
 await get(p,'Open '+title).click();await p.locator('.decision-btn.want').click();await p.getByRole('dialog').getByRole('button',{name:/Save changes/}).click();await closeScan(p);await get(p,'Wishlist').click();await expect(get(p,'Open '+title)).toBeVisible()
 await get(p,'Unowned').click();await get(p,'Open '+title).click();await moreDetails(p);await get(p,'Remove from library').click();await get(p,'Keep book').click();await close(p)
 await get(p,'Open account').click();await p.getByRole('button',{name:/^Log out/}).click();await get(p,'Use a device library').click();await get(p,'Create a device-only library').click();await p.getByRole('textbox',{name:'Reader name',exact:true}).fill('Other');await p.getByLabel('Email',{exact:true}).fill('other@example.test');await p.getByLabel('Password',{exact:true}).fill('new-library-2026');await get(p,'Create device library').click();await nav(p,'Library');await expect(p.getByRole('heading',{name:'Add a book to your shelf'})).toBeVisible()
})
test('ratings tags lending title edit and region preference persist',async({page:p})=>{
 await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);
 await nav(p,'Library');await get(p,'Open '+title).click();await moreDetails(p);
 await p.locator(".progress-fields summary").nth(1).click();
 await p.getByRole('radio',{name:'4.5 of 5 stars'}).click();
 await p.getByLabel(/Tags/).fill('sci-fi, gifts');await p.getByLabel(/Shelf or box location/).fill('Box 3');
 await p.locator(".progress-fields summary").nth(2).click();
 await p.getByLabel('Lent to').fill('Sam');await p.getByLabel('Due back').fill('2027-01-15');
 await p.locator(".progress-fields summary").nth(3).click();
 await p.getByLabel('Title',{exact:true}).fill('The Creative Act (Revised)');await get(p,'Save changes').click();await closeScan(p);
 await p.reload();await nav(p,'Reading desk');await expect(p.locator('.current-card h2')).toContainText('Revised');
 await nav(p,'Library');await expect(p.locator('.genre')).toContainText('Lent to Sam');await expect(p.locator('.genre')).toContainText('★');
 await get(p,'Open account').click();await p.getByLabel('Catalog region').selectOption('US');await p.waitForTimeout(600);
 await p.reload();await expect(p.getByLabel('Catalog region')).toHaveValue('US');
})
test('csv import merge and export round-trip',async({page:p})=>{
 await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);
 await get(p,'Open account').click();await p.getByRole('button',{name:/^Import Goodreads/}).click();
 const csv='ISBN,Title,Author,My Rating,Exclusive Shelf,Bookshelves,Date Added\r\n9780593652886,The Creative Act,Rick Rubin,5,read,to-read,2024-01-01\r\n9780441172719,Dune,Frank Herbert,4,read,,2024-02-01\r\n,No ISBN Enji,,3,,g\n';
 await p.getByLabel('Library backup file').setInputFiles({name:'goodreads.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await expect(p.getByText(/1 new books/)).toBeVisible();await get(p,'Import books').click();
 await nav(p,'Library');await expect(get(p,'Open Dune')).toBeVisible();
 await get(p,'Open account').click();await p.getByRole('button',{name:/^Export CSV/}).click();
 const dl=p.waitForEvent('download');await get(p,'Download CSV').click();const result=await dl;
 const text=(await readFile((await result.path())!)).toString('utf8');
 expect(text).toContain('9780593652886');expect(text).toContain('9780441172719');
})
test('removing a book can be undone',async({page:p})=>{
 await localReader(p);await scan(p,id);await saveOwned(p);await closeScan(p);
 await nav(p,'Library');await get(p,'Open '+title).click();await moreDetails(p);await get(p,'Remove from library').click();await get(p,'Remove book').click();
 await expect(p.getByRole('button',{name:'Undo'})).toBeVisible();await get(p,'Undo').click();
 await nav(p,'Reading desk');await expect(p.locator('.current-card h2')).toHaveText(title);
})

