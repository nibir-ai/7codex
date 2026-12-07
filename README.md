<h1>
  <picture>
    <source media="(max-width: 600px)" srcset="docs/readme/jacket-mobile.jpg">
    <img src="docs/readme/jacket.jpg" alt="7codex · A personal reading journal for Android and web" width="1040">
  </picture>
</h1>

A friend hands you a paperback. Scan its ISBN and jot down why they thought of you. Weeks later, open the same entry to find your bookmark and the passage you wanted to talk about.

**[Download the Android beta][apk]** · [See what's coming in 0.5.0](#upcoming-in-050) · [Request&nbsp;a&nbsp;feature](#request-a-feature)

## Back to page 84

<picture>
  <source media="(max-width: 600px)" srcset="docs/readme/reading-room-mobile.png">
  <img src="docs/readme/reading-room.png" alt="A sample shelf with Dune bookmarked at page 84 and a notebook entry on that page about bringing the map of Arrakis to book club." width="1000">
</picture>

On this shelf, searching the notebook for *book club* takes you straight to that note in *Dune*. You can also photograph a passage and file it under its page number.

- **At the bookshop.** Search by title or author, or scan the barcode. Give a wishlist book a purchase priority. When you bring it home, marking it owned keeps the reason you saved it.
- **Between chapters.** Borrowed books get bookmarks, notes, and reading logs too. On Android, the home screen widgets can open your current book or log a reading day.
- **On your devices.** Choose an encrypted device-only library or sign in to sync your shelf across Android and the web. A portable backup includes your books, notes, page photos, and reading logs.

## Upcoming in 0.5.0

Try these two features today in the first public beta. [Beta release notes][beta]

**A guided first visit.** Follow the highlights, save a book to your wishlist, and find your way to Activity and Notebook. Confetti marks the finish. Skip the tour or replay it from Account.

**Recommendations with a reason.** Read, log, or rate three different works to start seeing on-device taste matches. **Liked it** and **Not for me** steer suggestions and ISBN scan results. On this sample shelf, liking *Persuasion* brought up another Jane Austen novel.

<img src="docs/readme/taste-match.png" width="380" alt="Pride and Prejudice, 87% taste match. You liked Persuasion, also by Jane Austen.">

## Try 7codex

**On Android 7 or newer,** download the APK from the first beta release and open it on your phone to install. [Download the signed APK][apk]

**In a browser,** unzip the web build and serve its contents at localhost or over HTTPS. [Download the web build][web]

**To run from source,** install Node.js 22.12 or newer, unzip the beta source, then run these commands in the project folder. [Download the beta source][source]

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. [Developer guide](docs/development.md)

## Request a feature

Tell us what you were trying to do with a book and what would have helped. For example, “I lend books to friends and want to remember who has my copy.” Mention whether you read on Android, the web, or both. If someone has already suggested it, add your example to their issue.

[Browse existing requests][issues] · **[Write a request][request]**

[beta]: https://github.com/nibir-ai/7codex/releases/tag/v0.5.0-beta.1
[apk]: https://github.com/nibir-ai/7codex/releases/download/v0.5.0-beta.1/7codex-0.5.0-beta.1-android.apk
[web]: https://github.com/nibir-ai/7codex/releases/download/v0.5.0-beta.1/7codex-0.5.0-beta.1-web.zip
[source]: https://github.com/nibir-ai/7codex/archive/refs/tags/v0.5.0-beta.1.zip
[issues]: https://github.com/nibir-ai/7codex/issues?q=is%3Aissue
[request]: https://github.com/nibir-ai/7codex/issues/new?body=%23%23%20What%20I%27d%20like%20to%20do%0A%0A%0A%23%23%20When%20this%20would%20help%0A%0A%0A%23%23%20Where%20I%20read%0A%0AAndroid%2C%20web%2C%20or%20both
