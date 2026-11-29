# FFXIV Progression Checklist

A phone-first checklist for a free-trial, self-imposed expansion lock run through
*A Realm Reborn*, *Heavensward* and *Stormblood* — finish each realm completely
before crossing into the next.

**Live:** https://booksandgames201-ship-it.github.io/ffxiv-checklist/

## What it is

One static page. Open it, bookmark it, add it to the home screen. Progress and
notes live in the browser's local storage on the device, so there is no account,
no server and no sync. After the first visit it works offline.

## Layout

```
content/checklist.md     the master document — edit this, nothing else
build.mjs                parses it and writes index.html, sw.js, manifest.webmanifest
src/app.css              the visual layer
src/app.js               ticks, notes, filters, search, tab routing
assets/arr|hw|sb.webp    chapter banners (Square Enix key art)
assets/icons/            app icon, drawn by tools/make-icons.ps1
tools/serve.mjs          local preview server
tools/phone-preview.html two 390x844 frames, for eyeballing the phone layout
```

## Changing the content

Edit `content/checklist.md`, then:

```powershell
cd C:\DML\ffxiv-checklist
node build.mjs          # rewrites index.html; fails loudly if an item is malformed
node tools/serve.mjs    # http://127.0.0.1:4173
```

Commit and push; GitHub Pages serves the repo root.

### Item format

```md
- [ ] **Title** {id: stable-key; Lv 50; ilvl 130; ~1h; solo}
  One-line gist, shown collapsed.
  Full detail, shown when the row is expanded.
```

- `id` is the storage key for the tick and the note — never reuse or change it.
- Remaining metadata become the chips. `solo`, `queue` and `mixed` also drive the
  access filter, so they are words with meaning, not labels.
- Optional items may start with `[Rank 1 · Raids]`; the rank becomes a badge.
- Chapter metadata is the `- key: value` block under each `## Chapter n:` heading.

## Art

Chapter banners are official Square Enix key art, fetched once and stored in
`assets/`. They are copyrighted and used for a personal, non-public-in-spirit
checklist; they are not covered by any licence granted here.

## Notes on the build

`build.mjs` throws if a chapter loses a section, an item has no metadata, or two
item ids collide, so a typo in the markdown cannot silently drop content.
