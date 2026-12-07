import {expect, test} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {loadCore} from "../src/core";
import {rankDiscoveries, rankShelf, readingTaste, tasteMatch, workKey} from "../src/recommendations";
import type {Book, Entry, Library} from "../src/types";
test.beforeAll(async () => loadCore(await readFile("public/reader.wasm")));

function edition(isbn: string, title: string, author: string, genre = ""): Book {
  return {isbn, title, author, genre, summary: ""};
}
function saved(book: Book, status: Entry["status"] = "Finished"): Entry {
  return {...book, status, added: 1, owned: true, want: false, priority: 0};
}

test("work identity keeps volumes and coauthors distinct and recognizes edition labels", () => {
  const book = edition("1", "Tides: Volume One", "Inés Ray & Kai Lin");
  expect(workKey(edition("2", "Tides: Volume One (25th Anniversary Edition)", "Kai Lin, Ines Ray"))).toBe(workKey(book));
  expect(workKey(edition("3", "Tides: Volume One: A Novel [Paperback]", book.author))).toBe(workKey(book));
  expect(workKey(edition("3", "Tides: Volume One, Revised Edition", "Lin, Kai; Ray, Inés"))).toBe(workKey(book));
  for (const title of ["Tides: Volume Two", "Tides (Volume Two)", "Tides: A Different Ending"]) {
    expect(workKey(edition("4", title, book.author))).not.toBe(workKey(book));
  }
  expect(workKey({...book, author: "Inés Ray, Ann Bell"})).not.toBe(workKey(book));
  expect(workKey({...book, title: "The Tide (North)"})).not.toBe(workKey({...book, title: "The Tide (South)"}));
});

test("separate editions contribute metadata and unique reading days to one example", () => {
  const first = edition("1", "River", "Mira Sen", "Nature");
  const second = edition("2", "River (Revised Edition)", first.author, "Ecology");
  const other = edition("3", "Loops", "Ada Roy", "Science");
  const last = edition("4", "Mountain", "Ben Bell", "Climbing");
  const library: Library = {
    books: [saved(first), saved(second, "Unread"), saved(other, "Reading"), saved(last, "Unread")],
    notes: [], activity: {"2026-09-03": ["1", "2", "4"], "2026-09-04": ["2"]},
  };
  const taste = readingTaste(library);
  expect(taste).toHaveLength(3);
  expect(taste.find(example => example.key === workKey(first))?.weight).toBeCloseTo(1.4 + 2 * .12);
  expect(tasteMatch({...second, isbn: "5"}, taste)).toBeNull();
  expect(tasteMatch(edition("6", "Marsh", "Cora Jay", "Ecology"), taste)?.reason).toContain("ecology");
  expect(tasteMatch(edition("7", "Joint Work", "Ann Bell & Mira Sen"), taste)).toMatchObject({
    count: 3, reason: "You’ve read work by Mira Sen.",
  });
  expect(tasteMatch(edition("8", "Mystery", "Unknown Author"), taste)).toBeNull();
  expect(tasteMatch(edition("9", "Marsh", "Sen, Mira"), taste)?.reason).toBe("You’ve read work by Mira Sen.");
});

test("discovery ranks duplicate editions by evidence and skips previously read works on both lists", () => {
  const first = edition("1", "North: Book One", "T. Lin", "Science Fiction");
  const alternate = edition("2", "North: Book One (Paperback)", first.author);
  const second = edition("3", "North: Book Two", first.author);
  const library: Library = {books: [
    saved(first), saved(alternate, "Unread"), saved(edition("4", "Passages", "A. Cole", "Essays")),
    saved(edition("5", "Orchard", "J. Green", "Gardening")), saved(second, "Unread"),
  ], notes: [], activity: {}};
  const taste = readingTaste(library);
  expect(rankShelf(library.books, taste).map(row => row.book.isbn)).toEqual(["3"]);
  const sparse = edition("6", "Visions", "D. Stone");
  const richer = edition("7", "Visions (Illustrated Edition)", sparse.author, "Sci-Fi");
  const picks = rankDiscoveries([alternate, {...first, isbn: "8"}, second, sparse, richer], library, taste);
  expect(picks.map(row => row.book.isbn)).toEqual(["7"]);
  expect(picks[0].match?.reason).toContain("science fiction");
});

test("changing a reaction reranks similar books, with a grounded reason", () => {
  const forest=saved(edition("a","Walking the Forest","Mira","Ecology"));
  const space=saved(edition("b","Walking the Stars","Noor","Astronomy"));
  const third=saved(edition("c","A Small Kitchen","Rob","Cooking"));
  const library:Library={books:[forest,space,third],activity:{},notes:[]};
  const woods=edition("d","Forest Canopies","Mira","Ecology"),stars=edition("e","Bright Stars","Noor","Astronomy");
  forest.reaction="liked";space.reaction="disliked";
  const picks=()=>rankDiscoveries([stars,woods],library,readingTaste(library));
  const first=picks();
  expect(first.map(p=>p.book)).toEqual([woods,stars]);
  expect(first[0].match!.percent-first[1].match!.percent).toBeGreaterThan(25);
  expect(first[0].match?.reason).toContain("Walking the Forest");expect(first[1].match?.reason).toContain("Not for me");
  forest.reaction="disliked";space.reaction="liked";expect(picks()[0].book).toBe(stars);
});

test("recent reading breaks a subject tie and near-equal discoveries include a different author", ()=>{
  const old=saved(edition("a","Ancient Atlas","First writer","History"));
  const recent=saved(edition("b","Desert Notes","Second writer","Nature"));
  const library:Library={books:[old,recent,saved(edition("c","Stonework","Third writer","Art"))],notes:[],
    activity:{"2024-01-01":["a"],"2026-12-06":["b"]}};
  const history=readingTaste(library,new Date(2026,11,7));
  expect(tasteMatch(edition("d","Rainfall","New writer","Nature"),history)!.percent)
    .toBeGreaterThan(tasteMatch(edition("e","Archaeology","New writer","History"),history)!.percent);
  const candidates=[edition("1","Garden One","Lee","Nature"),edition("2","Garden Two","Lee","Nature"),
    edition("3","Garden Three","Lee","Nature"),edition("4","Meadows","Pat","Nature")];
  expect(rankDiscoveries(candidates,library,history).slice(0,2).map(p=>p.book.author)).toEqual(["Lee","Pat"]);
});

test("the latest feedback across editions wins regardless of sync order", () => {
  const first=saved(edition("a","Under Ice","Pat Wells","Oceanography"));
  const revised=saved(edition("b","Under Ice (Revised Edition)","Pat Wells","Oceanography"));
  first.reaction="liked";first.reactionAt=100;
  revised.reaction="disliked";revised.reactionAt=200;
  const other=[saved(edition("c","Granite","Mira","Geology")),saved(edition("d","Sparks","Leo","Electronics"))];
  const candidate=edition("e","The Ice Edge","Pat Wells","Oceanography");
  for (const editions of [[first,revised],[revised,first]]) {
    const result=tasteMatch(candidate,readingTaste({books:[...editions,...other],activity:{},notes:[]}));
    expect(result?.count).toBe(3);expect(result?.reason).toContain("Not for me");
    expect(result!.percent).toBeLessThan(30);
  }
});

test("distinctive summary themes outrank generic fiction overlap", () => {
  const book=(id:string,title:string,summary:string)=>({...edition(id,title,id,"Fiction"),summary});
  const history=readingTaste({activity:{},notes:[],books:[
    saved(book("a","Pelagic","Marine researchers study krill migrations beneath Antarctic glaciers.")),
    saved(book("b","A Homecoming","Several families recall childhood friendships while gathering for the summer.")),
    saved(book("c","The Neighbours","Several families gather beside their summer cottages and rekindle childhood friendships.")),
    saved(book("d","Green Doors","Old friends bring their families together every summer.")),
  ]});
  const ice=book("e","Southern Seas","A crew follows krill migrations beneath Antarctic waters.");
  const generic=book("f","The Return","Families meet one summer and recall their secrets.");
  expect(tasteMatch(ice,history)!.percent).toBeGreaterThan(tasteMatch(generic,history)!.percent);
  expect(tasteMatch(ice,history)!.reason).toMatch(/antarctic|krill|migrations/);
});

test("an unread alternate edition fills missing metadata for a work already read", () => {
  const library: Library = {activity:{}, notes:[], books:[
    saved(edition("a","Under Ice","Pat Wells")),
    saved(edition("b","Under Ice (Paperback)","Pat Wells","Oceanography"), "Unread"),
    saved(edition("c","Granite","Mira","Geology")),saved(edition("d","Sparks","Leo","Electronics")),
  ]};
  const history=readingTaste(library);
  expect(history).toHaveLength(3);
  expect(tasteMatch(edition("e","Seafloor","Mo","Oceanography"),history)?.reason).toContain("oceanography");
});
