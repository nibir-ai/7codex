# Building and running 7codex

This guide covers local setup, Android packaging, the shared Rust modules, and how the library stores and syncs reading data. [Back to the product page](../README.md)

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

The bundle is written to `android/app/build/outputs/bundle/release/app-release.aab`. For GitHub distribution, set the same signing variables and run `:app:assembleRelease` in place of `:app:bundleRelease`. The signed APK is at `android/app/build/outputs/apk/release/app-release.apk`. Keep a secure backup of the signing key and its password. Android requires the same signer for updates to the public beta.

Host the web build before submitting the store listing. The public privacy and account deletion pages are at `/privacy/index.html` and `/delete-account/index.html`. The deletion page opens authenticated account management and requires explicit confirmation. Supply the publisher's public contact on the privacy page and the listing.

## How the library works

- Android uses CameraX for a rear-camera preview, tap-to-focus, zoom, and a light on supported phones. The scanner decodes luminance rows locally with ZXing, including soft or rotated EAN-13 labels. Browser camera and image scanning use the Rust engine in `core/`. The shared WebAssembly binary checks ISBNs, converts ISBN-10, enhances page photos, and calculates reading streaks on both platforms.
- Lookups check the reader’s shelf, eight bundled editions, and cached metadata first. The hosted lookup checks Google Books for the scanned edition. Apple Books and Open Library provide additional coverage. You can enter a missing edition by hand. Available summaries vary by edition.
- Title and author search checks the shelf immediately and requests ISBN-identified editions through the existing Supabase book lookup. The endpoint uses Google Books, falls back to Open Library, and caches searches. Bundled editions remain available offline. A pasted ISBN-10 or ISBN-13 opens the edition directly.
- Reading status is independent of ownership, so borrowed books can be read, logged and finished. The wishlist can keep a recommendation or reason alongside purchase priority. Mark as owned keeps that record, bookmark and notes.
- The desk resumes the most recently read book and lets you switch books or update a bookmark directly. When only wishlist books are available it shows the highest priority. A page bookmark can include the edition’s total pages. Advancing it adds one reading day, and reaching the last page marks the book finished. The reading desk can also log today in one tap.
- The reading log displays swipeable book covers, with direct search for larger shelves and keyboard navigation and a full-width, local library search. Returning from book details restores the search query and position.
- Library → For you suggests unread books on your shelf and books to discover. In Book details, use **Liked it** or **Not for me** to steer future suggestions. After three distinct works have reading activity or feedback, the app can estimate a taste match for a suggestion or ISBN scan. It weighs explicit feedback, finished books, recent reading days, shared authors, specific subjects and distinctive words from book descriptions. The explanation names the evidence behind a match. Similar-scoring discoveries make room for other authors and subjects.
- Ranking runs on the device. Recognized editions contribute to one reading history, and a work cannot boost its own score. A scan with too little comparable information omits the estimate. Ratings travel with a book through backup and account sync.
- You can add a discovery straight to your wishlist or open its details and return to the same place in the list. Fiction and nonfiction refresh independently and remain available offline. The catalog uses the same two subject queries for every reader.
- Android includes two resizable home screen widgets. Continue reading opens the edition or its bookmark. Reading week shows the streak, the seven days and the weekly goal, with a shortcut to log a book. Add either widget in Account or the home screen widget picker.
- The notebook can start a note for any saved book, record an optional page number, and reopen a specific search result. Unsubmitted new notes stay available while navigating in the current signed-in session. It also supports editing, page attachment replacement, and confirmed note deletion. In Account, a portable `.7codex` backup exports books, notes, photographs, and reading logs. Restore previews additions and keeps existing records. Android uses the system file picker for both directions. Exported backup files are readable by anyone who has the file.
- A reading log records a local calendar date and a book. Logging multiple books in one day counts as one streak day. The current streak remains available through the day after the last entry.
- A synced account keeps an offline cache in IndexedDB. Book records, notes, day entries, and settings sync individually over Supabase. Postgres row-level security restricts reads to the owner. Writes check the previous revision, and Account lets the reader resolve competing edits. A captured page travels with its note.
- Device-only libraries use a per-account PBKDF2-SHA256 key with 600,000 iterations and AES-GCM encryption for books, notes, and page images. Clearing app or site data removes that device’s library. Account supports importing an existing device library into a signed-in shelf.

## Supabase

The client uses the existing Margin project. Android returns from sign-in and password reset through `app.sevencodex.reader://auth/callback` and `app.sevencodex.reader://auth/recovery`. The localhost preview and development redirects are listed in `supabase/config.toml`. For a new web origin, add its HTTPS callback and recovery paths to the project’s authorized redirect list and serve `index.html` for both paths.

To point the app at a different project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` before building. Apply the reader migration, enable the sign-in providers, and deploy the Edge functions with their server-side credentials. The shared Edge functions also depend on the original project’s rate-limit and account-management database functions. The Google Books credential stays on the server.

## Build the Rust app

The Android and web apps share the Rust screens in `core/screens/src`. They compile to `screens.wasm`, which renders the screens and runs the guided tour. The Rust library in `core/src` compiles to `reader.wasm` and handles recommendations, ISBNs, image processing and streaks. React DOM displays the elements Rust emits. TypeScript connects user input, storage and sync, and Capacitor connects Android camera, widget and file-picker integrations.

Both compiled modules are included. The dev server, production build and core tests check their fingerprints against the Rust sources and rebuild stale modules. For Rust development, install Cargo and its WebAssembly target, then build from the repository root.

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

Browser tests use Edge on Windows and Playwright Chromium elsewhere. Install the latter with `npx playwright install chromium` if needed. The suite exercises the first-install tour and replay, feedback-driven ranking, streamed and photographed barcodes, account access, offline reloads, notes with attachments, purchase priorities and mobile navigation.

## Design and assets

The dark interface uses Geist, Barlow Condensed, and IBM Plex Mono. The onboarding paperback rotates from the cover to the edition’s barcode. The weekly reading dial, expandable navigation, sheet transitions, and Android haptics respond to reader actions. Account includes motion and haptic controls. The bundled catalog displays publisher cover art from Penguin Random House and the Apple Books catalog. Lucide supplies the interface icons.

The reading calendar and reduced-motion behavior draw on [Streak](https://github.com/InlitX/streak). The other interaction references were [Breezy Weather](https://github.com/breezy-weather/breezy-weather), [Gramophone](https://github.com/FoedusProgramme/Gramophone), and [Kvaesitso](https://github.com/MM2-0/Kvaesitso).
