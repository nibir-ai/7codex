# 7codex

7codex is a scanner-first bookshelf for shops: open it, scan or type a book, and instantly know whether you own it, own another edition, wishlisted it, or lent it out — then save it as owned or to-buy in one tap. A slim reading strip underneath keeps your current book, bookmark and streak one tap away. Everything is private and offline-first: device libraries are encrypted on the phone, synced accounts store structured rows in Supabase, and **all taste intelligence is computed locally** — an optional three-question setup (genres, pace, mood, favourite/avoid authors) seeds local recommendations that never leave the device. Google or email sign-in syncs a shelf between Android and the web. New email accounts on the configured project open immediately after sign-up. Device-only libraries also support reading notes, emoji, and photographed pages.

## Run locally

Install Node.js 22.12 or newer, then run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. For an installable web build with offline support, run `npm run build` and `npm run preview`. Serve the contents of `dist/` over HTTPS when hosting the app. Browser camera access works on localhost or HTTPS.

## Android

The Android project uses Capacitor 8, JDK 21, and Android SDK 36. Set `JAVA_HOME` and `ANDROID_HOME` to those installations, or open the project in Android Studio.

```powershell
npm run android:sync
.\android\gradlew.bat -p android :app:assembleDebug
```

The installable development APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. From macOS or Linux, run `./android/gradlew -p android :app:assembleDebug`.

## Android release

The release build enables R8 and resource shrinking. Set `SEVENCODEX_UPLOAD_STORE` to the publisher's upload keystore path and set `SEVENCODEX_UPLOAD_ALIAS`, `SEVENCODEX_STORE_PASSWORD`, and `SEVENCODEX_KEY_PASSWORD` in the build environment. Keep these credentials outside the project. Without those variables Gradle can build an unsigned bundle for validation.

```powershell
npm run android:sync
.\android\gradlew.bat -p android :app:bundleRelease
```

The bundle is written to `android/app/build/outputs/bundle/release/app-release.aab`. Host the web build before submitting the store listing. The public privacy and account deletion pages are at `/privacy/index.html` and `/delete-account/index.html`. The deletion page opens authenticated account management and requires explicit confirmation. Supply the publisher's public contact on the privacy page and the listing.

## How the library works

- Android uses CameraX for a rear-camera preview, tap-to-focus, zoom, and a light on supported phones. The scanner decodes luminance rows locally with ZXing, including soft or rotated EAN-13 labels. Browser camera and image scanning use the Rust engine in `core/`; photo decoding runs in a Web Worker (`src/scanWorker.ts`) with a main-thread fallback, so the UI stays responsive on large images. The shared WebAssembly binary checks ISBNs, converts ISBN-10, enhances page photos, and calculates reading streaks on both platforms.
- Lookups check the reader’s shelf, eight bundled editions, and cached metadata first. The hosted lookup checks Google Books for the scanned edition. Apple Books and Open Library provide additional coverage. You can enter a missing edition by hand. Available summaries vary by edition.
- Title and author search checks the shelf immediately and requests ISBN-identified editions through the existing Supabase book lookup. The endpoint uses Google Books, falls back to Open Library, and caches searches. Bundled editions remain available offline. A pasted ISBN-10 or ISBN-13 opens the edition directly.
- Reading status is independent of ownership, so borrowed books can be read, logged and finished. The wishlist can keep a recommendation or reason alongside purchase priority. Mark as owned keeps that record, bookmark and notes. Books can also carry a half-star rating, tags, a shelf/box location, borrowed-from / lent-to records with an optional due-back date, and editable title/author/cover. Removing a book or note offers Undo (toast button or Ctrl/Cmd+Z). Scanning a book you already own, own another edition of, have wishlisted, or have lent out shows a duplicate warning first.
- Imports and exports: Goodreads and StoryGraph CSV can be imported (ISBN-keyed, existing entries win) and the library exported as a Goodreads-compatible CSV from Account. The .7codex backup now also carries preferences and reader name.
- Home leads with the scanner: a full-width scan hero, a type-to-check field that answers from your local shelf first, and shelf counts (owned / wishlist top pick / lent out). Below it, a slim strip resumes the most recently read book — switch books, update the bookmark, or log today in one tap. A page bookmark can include the edition’s total pages; advancing it adds one reading day, and reaching the last page marks the book finished. The full Activity calendar remains reachable via `#activity` deep links and the week strip.
- The reading log displays swipeable book covers, with direct search for larger shelves and keyboard navigation and a full-width, local library search. Returning from book details restores the search query and position.
- Library → For you ranks locally available books using on-device reading history blended with the optional setup answers (genres, pace, mood, favourite/avoid authors). The seed dominates early and fades as real reading accumulates; avoided subjects score low immediately. Same-work editions are excluded from their own score. The score is a heuristic, computed entirely on-device; your taste profile is stored only as ordinary preference rows in your own account/library file and is never sent to catalog providers.
- Android includes two resizable home screen widgets. Continue reading opens the edition or its bookmark. Reading week shows the streak, the seven days and the weekly goal, with a shortcut to log a book. Add either widget in Account or the home screen widget picker.
- The notebook can start a note for any saved book, record an optional page number, and reopen a specific search result. Unsubmitted new notes stay available while navigating in the current signed-in session. It also supports editing, page attachment replacement, and confirmed note deletion. In Account, a portable `.7codex` backup exports books, notes, photographs, and reading logs. Restore previews additions and keeps existing records. Android uses the system file picker for both directions. Exported backup files are readable by anyone who has the file.
- A reading log records a local calendar date and a book. Logging multiple books in one day counts as one streak day. The current streak remains available through the day after the last entry.
- A synced account keeps an offline cache in IndexedDB, sealed with a per-session AES-GCM key so the persisted cache is ciphertext at rest; signing out discards the key. Server copies in Supabase are stored as structured records (not end-to-end encrypted) — see the privacy page. Book records, notes, day entries, and settings sync individually over Supabase. Postgres row-level security restricts reads to the owner. Writes check the previous revision, and Account lets the reader resolve competing edits. A captured page travels with its note.
- The catalog region (Google Books market) is a preference in Account under Preferences; it defaults to India and can be changed per reader. Book lookups consult the server cache before consuming rate-limit quota.
- Device-only libraries use a per-account PBKDF2-SHA256 key with 600,000 iterations and AES-GCM encryption for books, notes, and page images. Clearing app or site data removes that device’s library. Account supports importing an existing device library into a signed-in shelf.

## Supabase

The client uses the existing Margin project. Android returns from sign-in and password reset through `app.sevencodex.reader://auth/callback` and `app.sevencodex.reader://auth/recovery`. The localhost preview and development redirects are listed in `supabase/config.toml`. For a new web origin, add its HTTPS callback and recovery paths to the project’s authorized redirect list and serve `index.html` for both paths.

To point the app at a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` before building. Apply both migrations (`20261206000100_reader_items.sql` and `20261207000100_backend_functions.sql` — the latter provides the self-contained `codex_reserve`, `codex_cache_get/set`, and `codex_delete_begin` RPCs the Edge functions use), enable the sign-in providers, and deploy the Edge functions with their server-side credentials (`GOOGLE_BOOKS_API_KEY`, `CODEX_OPENLIBRARY_CONTACT`). The Google Books credential stays on the server.

## Build the Rust engine

The repository includes the compiled engine so the interface can run with Node alone. After editing the Rust source, use a Rust installation with Cargo on PATH.

```sh
rustup target add wasm32-unknown-unknown
npm run build:core
npm test
```

## Verify

```sh
npm run build
npm test
npm run test:e2e
```

Browser tests use Edge on Windows and Playwright Chromium elsewhere. Install the latter with `npx playwright install chromium` if needed. The suite exercises streamed and photographed barcodes, account access, offline reloads, notes with attachments, purchase priorities, mobile navigation, CSV import/export, ratings/lending persistence, undo, and — via a mocked Supabase REST surface — sync push, pull, and title-keyed conflict resolution.

## Design and assets

The dark interface uses Geist, Barlow Condensed, and IBM Plex Mono. The onboarding paperback rotates from the cover to the edition’s barcode. The weekly reading dial, expandable navigation, sheet transitions, and Android haptics respond to reader actions. Account includes motion and haptic controls. The bundled catalog displays publisher cover art from Penguin Random House and the Apple Books catalog. Lucide supplies the interface icons.

The reading calendar and reduced-motion behavior draw on [Streak](https://github.com/InlitX/streak). The other interaction references were [Breezy Weather](https://github.com/breezy-weather/breezy-weather), [Gramophone](https://github.com/FoedusProgramme/Gramophone), and [Kvaesitso](https://github.com/MM2-0/Kvaesitso).

