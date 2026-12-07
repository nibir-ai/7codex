use regex::Regex;
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::LazyLock;
use unicode_normalization::{char::is_combining_mark, UnicodeNormalization};

const MIN_HISTORY: usize = 3;
type Terms = BTreeSet<String>;

#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct Book {
    isbn: String,
    title: String,
    author: String,
    genre: Option<String>,
    summary: String,
    status: String,
    current_page: Option<u32>,
    last_read_at: Option<f64>,
    reaction: Option<Reaction>,
    reaction_at: Option<u64>,
    owned: bool,
    want: bool,
    priority: u8,
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Reaction {
    Liked,
    Disliked,
}

fn normalized(text: &str) -> String {
    let mut result = String::new();
    let mut latin = false;
    let mut space = false;
    for c in text.nfkd().flat_map(char::to_lowercase) {
        if is_combining_mark(c) && latin || matches!(c, '\'' | '’') {
            continue;
        }
        if c.is_alphanumeric() || is_combining_mark(c) {
            if space && !result.is_empty() {
                result.push(' ');
            }
            result.push(c);
            space = false;
        } else {
            space = true;
        }
        if !is_combining_mark(c) {
            latin = c.is_ascii_alphabetic() || ('\u{00c0}'..='\u{024f}').contains(&c);
        }
    }
    result.nfc().collect()
}

static CREDITS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i);|\s+(?:&|and)\s+").unwrap());
static INVERTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^([^,]+),\s*([\pL\pM'’-]+(?:\s+\pL\.)*)$").unwrap());
static SUFFIX: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\s*(?:\(([^()]*)\)|\[([^\[\]]*)\]|(?:\s-\s|[,:–—])\s*([^,:()\[\]–—]+))\s*$")
        .unwrap()
});
static EDITION: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^(?:a novel|paperback|hardcover|hardback|(?:(?:\d+(?:st|nd|rd|th)?|first|second|third|revised|updated|expanded|anniversary|illustrated|collectors|deluxe|special|international|paperback|hardcover) )*edition)$").unwrap()
});
fn authors(byline: &str) -> BTreeMap<String, String> {
    let mut names = BTreeMap::new();
    for credit in CREDITS.split(byline) {
        let name = INVERTED.replace(credit.trim(), "$2 $1");
        for part in name.split(',') {
            let key = normalized(part);
            if !matches!(
                key.as_str(),
                "" | "unknown"
                    | "unknown author"
                    | "anonymous"
                    | "various"
                    | "various authors"
                    | "author unavailable"
            ) {
                names.insert(key, part.trim().to_owned());
            }
        }
    }
    names
}
fn work_key(book: &Book) -> String {
    let mut title = book.title.as_str();
    while let Some(caps) = SUFFIX.captures(title) {
        let label = caps.iter().skip(1).flatten().next().unwrap().as_str();
        if !EDITION.is_match(&normalized(label)) {
            break;
        }
        title = &title[..caps.get(0).unwrap().start()];
    }
    let title = normalized(title);
    let names = authors(&book.author)
        .into_keys()
        .collect::<Vec<_>>()
        .join("|");
    if title.is_empty() || names.is_empty() {
        book.isbn.clone()
    } else {
        format!("{title}|{names}")
    }
}

static STOP: LazyLock<Terms> = LazyLock::new(|| {
    "about across after again also along author before bestselling between book books both comes could edition every first from have into lives many more most novel only other over reader readers reading series should story than that their them then there these they this those through under what when where which while will with world would young".split_whitespace().map(str::to_owned).collect()
});
#[derive(Default, Serialize, Deserialize)]
struct Signals {
    authors: BTreeMap<String, String>,
    subjects: Terms,
    terms: Terms,
}
impl Signals {
    fn from_book(book: &Book) -> Self {
        let subjects = book
            .genre
            .as_deref()
            .unwrap_or("")
            .split([',', '/', ';', '>'])
            .map(|part| {
                let name = normalized(part);
                match name.as_str() {
                    "sci fi" | "scifi" => "science fiction".into(),
                    "non fiction" => "nonfiction".into(),
                    _ => name,
                }
            })
            .filter(|s| !s.is_empty() && s != "general")
            .collect();
        let words = normalized(&format!("{} {}", book.title, book.summary));
        let terms = words
            .split_whitespace()
            .filter(|s| {
                s.chars().count() >= 4 && !STOP.contains(*s) && s.chars().any(char::is_alphabetic)
            })
            .take(120)
            .map(str::to_owned)
            .collect();
        Self {
            authors: authors(&book.author),
            subjects,
            terms,
        }
    }
}

#[derive(Serialize, Deserialize)]
struct Example {
    key: String,
    title: String,
    editions: Terms,
    signals: Signals,
    weight: f64,
    recency: f64,
    reaction: Option<Reaction>,
}
#[derive(Default)]
struct History {
    last_reaction: Option<(u64, String)>,
    days: BTreeSet<i64>,
    latest: Option<i64>,
    finished: bool,
}

fn profile(books: &[Book], logs: &BTreeMap<i64, Vec<String>>, today: i64) -> Vec<Example> {
    let mut days_by_id: BTreeMap<&str, Vec<i64>> = BTreeMap::new();
    for (&day, ids) in logs.range(..=today) {
        for id in ids {
            days_by_id.entry(id).or_default().push(day);
        }
    }
    let mut works: BTreeMap<String, (Example, History)> = BTreeMap::new();
    let keyed: Vec<_> = books.iter().map(|book| (work_key(book), book)).collect();
    let engaged: BTreeSet<_> = keyed
        .iter()
        .filter(|(_, book)| {
            book.status != "Unread"
                || book.current_page.unwrap_or(0) > 0
                || book.reaction.is_some()
                || days_by_id.contains_key(book.isbn.as_str())
        })
        .map(|(key, _)| key.as_str())
        .collect();
    for (key, book) in &keyed {
        if !engaged.contains(key.as_str()) {
            continue;
        }
        let days = days_by_id.get(book.isbn.as_str());
        let (example, history) = works.entry(key.clone()).or_insert_with(|| {
            (
                Example {
                    key: key.clone(),
                    title: book.title.clone(),
                    editions: Terms::new(),
                    signals: Signals::default(),
                    weight: 1.0,
                    recency: 1.0,
                    reaction: None,
                },
                History::default(),
            )
        });
        if (book.title.len(), &book.title) < (example.title.len(), &example.title) {
            example.title.clone_from(&book.title);
        }
        let features = Signals::from_book(book);
        example.signals.authors.extend(features.authors);
        example.signals.subjects.extend(features.subjects);
        example.signals.terms.extend(features.terms);
        example.editions.insert(book.isbn.clone());
        if let Some(reaction) = book.reaction {
            let order = (book.reaction_at.unwrap_or(0), book.isbn.clone());
            if history
                .last_reaction
                .as_ref()
                .is_none_or(|previous| order > *previous)
            {
                example.reaction = Some(reaction);
                history.last_reaction = Some(order);
            }
        }
        history.finished |= book.status == "Finished";
        if let Some(days) = days {
            history.days.extend(days);
        }
        if let Some(stamp) = book.last_read_at {
            let day = (stamp / 86_400_000.).floor() as i64;
            if day <= today {
                history.latest = history.latest.max(Some(day));
            }
        }
    }
    works
        .into_values()
        .map(|(mut example, history)| {
            example.weight =
                if history.finished { 1.4 } else { 1.0 } + 0.12 * history.days.len().min(5) as f64;
            if let Some(day) = history.days.last().copied().max(history.latest) {
                example.recency = 0.85 + 0.45 / (1.0 + (today - day) as f64 / 90.);
            }
            example
        })
        .collect()
}

#[derive(Serialize)]
struct Match {
    percent: u8,
    count: usize,
    reason: String,
}

// Inverse document frequency gives a distinctive term more influence than a word
// present in nearly every description. Compute the frequencies once per ranking batch.
struct Scorer<'a> {
    history: &'a [Example],
    frequency: BTreeMap<&'a str, usize>,
    norms: Vec<f64>,
}
impl<'a> Scorer<'a> {
    fn new(history: &'a [Example]) -> Self {
        let mut frequency = BTreeMap::new();
        for sample in history {
            for word in &sample.signals.terms {
                *frequency.entry(word.as_str()).or_default() += 1;
            }
        }
        let mut scorer = Self {
            history,
            frequency,
            norms: Vec::new(),
        };
        scorer.norms = history
            .iter()
            .map(|s| scorer.term_norm(&s.signals.terms, &[], history.len()))
            .collect();
        scorer
    }
    fn term_norm(&self, terms: &Terms, excluded: &[&Example], count: usize) -> f64 {
        terms
            .iter()
            .map(|term| self.idf(term, excluded, count).powi(2))
            .sum()
    }
    fn idf(&self, term: &str, excluded: &[&Example], count: usize) -> f64 {
        let df = self.frequency.get(term).copied().unwrap_or(0)
            - excluded
                .iter()
                .filter(|e| e.signals.terms.contains(term))
                .count();
        0.3 + ((count as f64 + 1.) / (df as f64 + 1.)).ln()
    }
    fn estimate(&self, book: &Book, key: &str, candidate: &Signals) -> Option<Match> {
        if self.history.len() < MIN_HISTORY {
            return None;
        }
        let same = |s: &Example| s.key == key || s.editions.contains(&book.isbn);
        let excluded: Vec<_> = self.history.iter().filter(|s| same(s)).collect();
        let count = self.history.len() - excluded.len();
        if count < MIN_HISTORY {
            return None;
        }
        let weighted: Vec<_> = candidate
            .terms
            .iter()
            .map(|t| (t, self.idf(t, &excluded, count)))
            .collect();
        let norm: f64 = weighted.iter().map(|(_, w)| w * w).sum();
        let (mut peak, mut negative, mut sum, mut total, mut support) =
            (0f64, 0f64, 0f64, 0f64, 0f64);
        let mut positive_reason = "Little overlap with your reading so far.".to_string();
        let mut negative_reason = String::new();
        let mut comparable = false;
        for (i, sample) in self.history.iter().enumerate().filter(|(_, s)| !same(s)) {
            let reference = &sample.signals;
            let author = candidate
                .authors
                .iter()
                .find(|(name, _)| reference.authors.contains_key(*name))
                .map(|(_, display)| display);
            let mut subjects = candidate.subjects.intersection(&reference.subjects);
            let broad = |s: &str| matches!(s, "fiction" | "nonfiction");
            let subject = subjects
                .clone()
                .find(|s| !broad(s))
                .or_else(|| subjects.next());
            if author.is_none()
                && (candidate.subjects.is_empty() || reference.subjects.is_empty())
                && (candidate.terms.len() < 4 || reference.terms.len() < 4)
            {
                continue;
            }
            comparable = true;
            let mut shared: Vec<_> = weighted
                .iter()
                .filter(|(term, _)| reference.terms.contains(*term))
                .collect();
            shared.sort_by(|a, b| b.1.total_cmp(&a.1));
            let text_score = if shared.len() < 2 || norm == 0. {
                0.
            } else {
                let ref_norm = if excluded.is_empty() {
                    self.norms[i]
                } else {
                    self.term_norm(&reference.terms, &excluded, count)
                };
                let overlap: f64 = shared.iter().map(|(_, w)| w * w).sum();
                (overlap / (norm * ref_norm).sqrt()).min(1.) * 0.72
            };
            let author_score = if author.is_some() { 0.88 } else { 0. };
            let subject_score = subject.map_or(0., |s| if broad(s) { 0.16 } else { 0.68 });
            let similarity = 1. - (1. - author_score) * (1. - subject_score) * (1. - text_score);
            let confidence = (sample.weight * sample.recency).min(2.5);
            let explicit = sample.reaction == Some(Reaction::Liked);
            let strength = similarity
                * if explicit {
                    1.
                } else {
                    (0.82 + 0.07 * confidence).min(1.)
                };
            if sample.reaction == Some(Reaction::Disliked) {
                if similarity > negative {
                    negative = similarity;
                    negative_reason =
                        format!("Resembles {}, which you marked “Not for me”.", sample.title);
                }
                continue;
            }
            let weight = confidence * if explicit { 2.2 } else { 1. };
            sum += weight * similarity;
            total += weight;
            if similarity >= 0.34 {
                support += strength * weight;
            }
            if strength <= peak {
                continue;
            }
            peak = strength;
            positive_reason = if let Some(name) = author {
                if explicit {
                    format!("You liked {}, also by {name}.", sample.title)
                } else {
                    format!("You’ve read work by {name}.")
                }
            } else if let Some(subject) = subject.filter(|_| subject_score >= text_score) {
                format!(
                    "Shares the subject “{subject}” with {}{}.",
                    sample.title,
                    if explicit { ", a book you liked" } else { "" }
                )
            } else {
                format!(
                    "Shares “{}” and “{}” with {}.",
                    shared[0].0, shared[1].0, sample.title
                )
            };
        }
        if !comparable {
            return None;
        }
        let mean = if total > 0. { sum / total } else { 0. };
        let score =
            26. + 48. * peak + 18. * mean + 7. * (1. - (-support / 2.).exp()) - 42. * negative;
        let reason = if negative >= 0.5 && negative >= peak {
            negative_reason
        } else {
            positive_reason
        };
        Some(Match {
            percent: score.round().clamp(4., 98.) as u8,
            count,
            reason,
        })
    }
}

#[derive(Serialize)]
struct Pick {
    index: usize,
    #[serde(rename = "match")]
    affinity: Option<Match>,
}
struct Candidate {
    pick: Pick,
    key: String,
    author: String,
    subject: String,
    score: i16,
    priority: u8,
}

fn rank(books: &[Book], saved: &[Book], history: &[Example], shelf: bool) -> Vec<Pick> {
    let scorer = Scorer::new(history);
    let mut excluded: Terms = saved.iter().map(work_key).collect();
    if shelf {
        excluded.extend(history.iter().map(|e| e.key.clone()));
    }
    let mut ids: Terms = saved.iter().map(|b| b.isbn.clone()).collect();
    let mut rows = Vec::new();
    for (index, book) in books.iter().enumerate() {
        let key = work_key(book);
        if ids.contains(&book.isbn)
            || excluded.contains(&key)
            || (shelf && (book.status != "Unread" || !(book.owned || book.want)))
        {
            continue;
        }
        let signals = Signals::from_book(book);
        let affinity = scorer.estimate(book, &key, &signals);
        let score = affinity.as_ref().map_or(0, |m| m.percent as i16);
        rows.push(Candidate {
            pick: Pick { index, affinity },
            key,
            score,
            priority: if shelf { book.priority } else { 0 },
            author: signals.authors.into_keys().next().unwrap_or_default(),
            subject: signals
                .subjects
                .into_iter()
                .find(|s| s != "fiction" && s != "nonfiction")
                .unwrap_or_default(),
        });
    }
    rows.sort_by(|a, b| b.score.cmp(&a.score).then(b.priority.cmp(&a.priority)));
    rows.retain(|r| {
        !ids.contains(&books[r.pick.index].isbn) && !excluded.contains(&r.key) && {
            ids.insert(books[r.pick.index].isbn.clone());
            excluded.insert(r.key.clone());
            true
        }
    });
    if shelf {
        rows.truncate(3);
    } else if history.len() >= MIN_HISTORY {
        // Only reorder near-ties at the top. Keep the displayed affinity independent of diversity.
        let mut authors = BTreeMap::<String, i16>::new();
        let mut subjects = BTreeMap::<String, i16>::new();
        for pos in 0..rows.len().min(12) {
            let adjusted = |r: &Candidate| {
                r.score
                    - 4 * authors.get(&r.author).copied().unwrap_or(0).min(2)
                    - subjects.get(&r.subject).copied().unwrap_or(0).min(2)
            };
            let mut best = pos;
            for i in pos + 1..rows.len() {
                if adjusted(&rows[i]) > adjusted(&rows[best]) {
                    best = i;
                }
            }
            rows[pos..=best].rotate_right(1);
            let chosen = &rows[pos];
            if !chosen.author.is_empty() {
                *authors.entry(chosen.author.clone()).or_default() += 1;
            }
            if !chosen.subject.is_empty() {
                *subjects.entry(chosen.subject.clone()).or_default() += 1;
            }
        }
    }
    rows.into_iter().map(|r| r.pick).collect()
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Request {
    book: Book,
    books: Vec<Book>,
    saved: Vec<Book>,
    history: Vec<Example>,
    logs: BTreeMap<i64, Vec<String>>,
    today: i64,
}
thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}
#[no_mangle]
pub extern "C" fn recommendation_input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|b| {
        b.resize(len, 0);
        b.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn recommendation_output() -> *const u8 {
    OUTPUT.with_borrow(|b| b.as_ptr())
}
#[no_mangle]
pub extern "C" fn recommend(operation: u32) -> usize {
    let response = INPUT
        .with_borrow(|bytes| -> serde_json::Result<Vec<u8>> {
            let request: Request = serde_json::from_slice(bytes)?;
            match operation {
                0 => serde_json::to_vec(&work_key(&request.book)),
                1 => serde_json::to_vec(&profile(&request.books, &request.logs, request.today)),
                2 => serde_json::to_vec(&Scorer::new(&request.history).estimate(
                    &request.book,
                    &work_key(&request.book),
                    &Signals::from_book(&request.book),
                )),
                3 | 4 => serde_json::to_vec(&rank(
                    &request.books,
                    &request.saved,
                    &request.history,
                    operation == 4,
                )),
                _ => Ok(Vec::new()),
            }
        })
        .unwrap_or_default();
    OUTPUT.with_borrow_mut(|out| {
        *out = response;
        out.len()
    })
}
