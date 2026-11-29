// Build the FFXIV progression checklist page from content/checklist.md.
//   node build.mjs
// Outputs index.html, sw.js and manifest.webmanifest in the project root.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");

/* ------------------------------------------------------------------ */
/* parse                                                               */
/* ------------------------------------------------------------------ */

const src = read("content/checklist.md").split(/\r?\n/);

const out = { title: "FFXIV Progression Checklist", preamble: {}, chapters: [] };
let chapter = null;
let section = null;
let item = null;
let move = null;
let para = null;

const ITEM_RE = /^- \[ \] \*\*(.+?)\*\*\s*\{(.+?)\}\s*$/;
const MOVE_RE = /^\d+\.\s+\*\*(.+?)\*\*\s*\{(.+?)\}\s*$/;
const META_RE = /^- ([a-z]+):\s*(.+)$/;
const BULLET_RE = /^- \*\*(.+?)\*\*\s*(?:—\s*|:\s*)?(.+)$/;
const GATE_RE = /^- \*\*(.+?)\*\*\s+—\s+(.+?)\s+—\s+(.+)$/;

function chipsOf(raw) {
  const chips = [];
  let id = null;
  for (const part of raw.split(";")) {
    const t = part.trim();
    if (!t) continue;
    const idm = /^id\s*:\s*(.+)$/.exec(t);
    if (idm) { id = idm[1].trim(); continue; }
    chips.push(t);
  }
  return { id, chips };
}

const ACCESS_WORDS = { solo: "solo", queue: "queue", mixed: "mixed" };

function accessOf(chips) {
  for (const c of chips) if (ACCESS_WORDS[c]) return ACCESS_WORDS[c];
  return "none";
}

function newSection(name) {
  return { name, desc: null, items: [], bullets: [], paras: [] };
}

for (const rawLine of src) {
  const line = rawLine.replace(/\s+$/, "");
  if (!line.trim()) { item = null; move = null; para = null; continue; }

  if (line.startsWith("# ")) { out.title = line.slice(2).trim(); continue; }

  if (line.startsWith("## ")) {
    const name = line.slice(3).trim();
    item = null; move = null; para = null; section = null;
    const ch = /^Chapter (\d+)\s*:\s*(.+)$/.exec(name);
    if (ch) {
      chapter = { no: Number(ch[1]), name: ch[2].trim(), meta: {}, sections: [], gates: null, enforced: [] };
      out.chapters.push(chapter);
    } else {
      chapter = null;
      out.preamble.name = name;
      out.preamble.sections = out.preamble.sections || [];
    }
    continue;
  }

  if (line.startsWith("### ")) {
    const name = line.slice(4).trim();
    item = null; move = null; para = null;
    section = newSection(name);
    if (chapter) chapter.sections.push(section);
    else out.preamble.sections.push(section);
    continue;
  }

  const container = chapter || out.preamble;

  // chapter meta: - key: value, only before the first ###
  if (chapter && !section) {
    const m = META_RE.exec(line);
    if (m) { chapter.meta[m[1]] = m[2].trim(); continue; }
  }

  const itemM = ITEM_RE.exec(line);
  if (itemM && section) {
    const { id, chips } = chipsOf(itemM[2]);
    item = {
      id: id || slug(itemM[1]),
      title: itemM[1].trim(),
      chips,
      access: accessOf(chips),
      gist: "",
      body: [],
    };
    section.items.push(item);
    move = null; para = null;
    continue;
  }

  const moveM = MOVE_RE.exec(line);
  if (moveM && section) {
    const { id, chips } = chipsOf(moveM[2]);
    move = { id: id || slug(moveM[1]), title: moveM[1].trim(), chips, gist: "", bullets: [], link: null };
    section.bullets.push(move);
    item = null; para = null;
    continue;
  }

  // indented continuation
  if (/^\s{2,}/.test(rawLine)) {
    const content = line.trim();

    if (item) {
      if (content.startsWith("→")) { item.link = content.replace(/^→\s*/, "").trim(); continue; }
      if (!item.gist) { item.gist = content; continue; }
      item.body.push(content);
      continue;
    }

    if (move) {
      if (content.startsWith("→")) { move.link = content.replace(/^→\s*/, "").trim(); continue; }
      const b = BULLET_RE.exec(content) || /^- (.+)$/.exec(content);
      if (b) {
        if (b[2] !== undefined) move.bullets.push({ label: b[1].trim(), text: b[2].trim() });
        else move.bullets.push({ label: null, text: b[1].trim() });
        continue;
      }
      if (!move.gist) { move.gist = content; continue; }
      move.gist += " " + content;
      continue;
    }

    continue;
  }

  // bullets
  if (line.startsWith("- ") && section) {
    const g = GATE_RE.exec(line);
    if (section.name === "Gates" && g) {
      section.bullets.push({ label: g[1].trim(), meta: g[2].trim(), detail: g[3].trim() });
      continue;
    }
    const b = BULLET_RE.exec(line);
    if (b) { section.bullets.push({ label: b[1].trim().replace(/:$/, ""), text: b[2].trim() }); continue; }
    section.bullets.push({ label: null, text: line.slice(2).trim() });
    continue;
  }

  // plain paragraph
  if (section) {
    if (para !== null) section.paras[para] += " " + line.trim();
    else { section.paras.push(line.trim()); para = section.paras.length - 1; }
  }
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

/* ------------------------------------------------------------------ */
/* structure                                                           */
/* ------------------------------------------------------------------ */

const pick = (ch, name) => ch.sections.find((s) => s.name.toLowerCase() === name.toLowerCase());

const CHAPTER_ACCENTS = {
  arr: { accent: "#5aa9d6", dim: "#2c5f7a", pos: "center 34%", numeral: "I" },
  hw: { accent: "#a9d8e8", dim: "#39627a", pos: "center 26%", numeral: "II" },
  sb: { accent: "#d8735e", dim: "#6d3329", pos: "center 52%", numeral: "III" },
};

for (const ch of out.chapters) {
  const art = (ch.meta.art || "").replace(/\.webp$/, "");
  ch.slug = art || "ch" + ch.no;
  ch.accent = CHAPTER_ACCENTS[ch.slug] || CHAPTER_ACCENTS.arr;
  ch.tint = ch.accent;
  ch.gates = pick(ch, "Gates");
  ch.enforced = pick(ch, "Enforced");
  ch.mandatory = pick(ch, "Mandatory");
  ch.optional = pick(ch, "Optional");
  ch.excluded = pick(ch, "Excluded");

  for (const key of ["mandatory", "optional", "excluded"]) {
    if (!ch[key]) throw new Error(`Chapter ${ch.no}: missing section "${key}"`);
    if (!ch[key].items.length) throw new Error(`Chapter ${ch.no}: "${key}" has no items`);
  }

  // optional items carry a "[Rank n · Kind]" prefix
  for (const it of (ch.optional ? ch.optional.items : [])) {
    const m = /^\[Rank (\d+)\s+·\s+([^\]]+)\]\s*(.+)$/.exec(it.title);
    if (m) { it.rank = Number(m[1]); it.kindLabel = m[2].trim(); it.title = m[3].trim(); }
  }
}

// sanity: every item has a unique id
const seen = new Set();
for (const ch of out.chapters) {
  for (const key of ["mandatory", "optional", "excluded"]) {
    for (const it of ch[key].items) {
      if (seen.has(it.id)) throw new Error("duplicate item id: " + it.id);
      seen.add(it.id);
    }
  }
}

/* ------------------------------------------------------------------ */
/* inline markdown                                                     */
/* ------------------------------------------------------------------ */

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(s) {
  let t = esc(s);
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*(.+?)\*/g, "<em>$1</em>");
  t = t.replace(/(X:\s?\d+(?:\.\d+)?\s+Y:\s?\d+(?:\.\d+)?)/g, '<span class="coord">$1</span>');
  t = t.replace(/→/g, "&#8594;");
  return t;
}

const plain = (s) => s.replace(/\*\*/g, "").replace(/\*/g, "");

/* ------------------------------------------------------------------ */
/* render                                                              */
/* ------------------------------------------------------------------ */

const ACCESS_LABEL = { solo: "100% solo", queue: "Needs players", mixed: "Mixed", none: "" };

function renderChips(it) {
  const out = [];
  for (const c of it.chips) {
    if (ACCESS_WORDS[c]) out.push(`<span class="chip" data-a="${c}">${ACCESS_LABEL[c]}</span>`);
    else out.push(`<span class="chip">${esc(c)}</span>`);
  }
  return `<span class="chips">${out.join("")}</span>`;
}

function renderItem(it, kind) {
  const search = plain([it.title, it.gist, ...it.body, ...it.chips].join(" ")).toLowerCase();
  const rank = it.rank ? `<span class="rank">Rank ${it.rank} · ${esc(it.kindLabel)}</span>` : "";
  const body = it.body.length
    ? it.body.map((p) => `<p>${inline(p)}</p>`).join("")
    : "";

  return `<article class="item" data-id="${it.id}" data-kind="${kind}" data-access="${it.access}" data-search="${esc(search)}">
  <div class="item-row">
    <button class="tick" role="checkbox" aria-checked="false" aria-label="Mark ${esc(plain(it.title))} done"></button>
    <button class="open" aria-expanded="false" type="button">
      <span class="item-title">${rank}${inline(it.title)}<span class="note-dot"></span></span>
      ${renderChips(it)}
      ${it.gist ? `<span class="gist">${inline(it.gist)}</span>` : ""}
    </button>
    <span class="caret" aria-hidden="true"></span>
  </div>
  <div class="item-body">
    ${body}
    <div class="note-wrap">
      <label for="n-${it.id}">Note</label>
      <textarea id="n-${it.id}" rows="2" placeholder="Where you left it, what went wrong…" spellcheck="false"></textarea>
    </div>
  </div>
</article>`;
}

function renderSection(sec, kind, title) {
  if (!sec) return "";
  const items = sec.items.map((it) => renderItem(it, kind)).join("\n");
  const note = sec.paras.length ? `<p class="sec-note">${inline(sec.paras.join(" "))}</p>` : "";
  return `<section class="section" data-kind="${kind}">
  <div class="sec"><h2>${title}</h2><span class="count" data-sec="${kind}">0 / ${sec.items.length} done</span></div>
  ${note}
  <div class="items">
${items}
  </div>
</section>`;
}

function renderToolbar() {
  return `<div class="toolbar">
    <div class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="#d8c79a" stroke-width="2"/><path d="M15.5 15.5L21 21" stroke="#d8c79a" stroke-width="2" stroke-linecap="round"/></svg>
      <input class="search-input" type="search" placeholder="Find a quest, NPC or place…" aria-label="Search this chapter" autocomplete="off">
      <button class="clear" type="button" aria-label="Clear search">&times;</button>
    </div>
    <div class="filters">
      <button class="chip-btn" type="button" data-fk="all" aria-pressed="true">All</button>
      <button class="chip-btn" type="button" data-fk="mandatory" aria-pressed="false">Mandatory</button>
      <button class="chip-btn" type="button" data-fk="optional" aria-pressed="false">Optional</button>
      <button class="chip-btn" type="button" data-fk="excluded" aria-pressed="false">Skipped</button>
      <span class="sep" aria-hidden="true"></span>
      <button class="chip-btn" type="button" data-left aria-pressed="false">What's left</button>
      <button class="chip-btn" type="button" data-fa="solo" aria-pressed="false">Solo</button>
      <button class="chip-btn" type="button" data-fa="group" aria-pressed="false">Needs players</button>
    </div>
  </div>`;
}

function renderGates(ch) {
  if (!ch.gates) return "";
  const rows = ch.gates.bullets
    .map((b) => {
      const isLock = /lock/i.test(b.label);
      return `<li${isLock ? ' class="is-lock"' : ""}><span class="g-label">${inline(b.label)}</span><span class="g-meta">${esc(b.meta)}</span><span class="g-detail">${inline(b.detail)}</span></li>`;
    })
    .join("\n      ");
  const paras = ch.gates.paras.map((p) => `<p${p.includes("Steps of Faith") ? ' class="note"' : ""}>${inline(p)}</p>`).join("");
  const lockLine = ch.meta.gate
    ? `<div class="lockline"><span class="lbl">The gate</span><p>${inline(ch.meta.gate)}</p></div>`
    : "";
  return `<section class="window">
  <header><h3>Gates</h3><span class="sub">Level ${esc(ch.meta.level || "")} · lock ilvl ${esc(ch.meta.lock || "")}</span></header>
  <div class="body">
    <ul class="gates">
      ${rows}
    </ul>
    ${lockLine}
    ${paras}
  </div>
</section>`;
}

function renderEnforced(ch) {
  if (!ch.enforced) return "";
  const who = (label) => (/by your lock/i.test(label) ? "lock" : /upgrade/i.test(label) ? "lock" : "game");
  const rows = ch.enforced.bullets
    .map((b) => `<li data-who="${who(b.label || "")}"><span class="lbl">${esc(b.label || "")}</span><p>${inline(b.text || "")}</p></li>`)
    .join("\n      ");
  return `<section class="window">
  <header><h3>Enforced</h3><span class="sub">what actually stops you</span></header>
  <div class="body"><ul class="enf">
      ${rows}
  </ul></div>
</section>`;
}

function renderChapterPage(ch) {
  const a = ch.accent;
  const metaBits = [];
  metaBits.push(`Level <b>${esc(ch.meta.level || "")}</b>`);
  metaBits.push(`Lock <b>ilvl ${esc(ch.meta.lock || "")}</b>`);

  return `<section class="page" data-page="${ch.slug}" role="tabpanel" style="--accent:${a.accent};--accent-dim:${a.dim};--art-pos:${a.pos}">
  <div class="banner" style="--art:url('assets/${ch.slug}.webp')">
    <div class="banner-in">
      <div class="banner-no">Chapter ${a.numeral} · Patches ${esc(ch.meta.patch || "")}</div>
      <h2>${esc(ch.name)}</h2>
      <div class="rule"></div>
      <div class="banner-meta">${metaBits.join('<span class="dot">·</span>')}</div>
    </div>
  </div>

  <div class="meter">
    <div class="m-lock">
      <div class="m-label">Mandatory <span data-n="mandatory">0/0</span></div>
      <div class="m-bar"><i data-bar="mandatory"></i></div>
    </div>
    <div class="m-opt">
      <div class="m-label">Optional <span data-n="optional">0/0</span></div>
      <div class="m-bar"><i data-bar="optional"></i></div>
    </div>
    <div class="m-skip">
      <div class="m-label">Skipped <span data-n="excluded">0/0</span></div>
      <div class="m-bar"><i data-bar="excluded"></i></div>
    </div>
  </div>

  ${renderToolbar()}

  ${renderGates(ch)}

  ${renderSection(ch.mandatory, "mandatory", "Mandatory")}
  ${renderSection(ch.optional, "optional", "Optional")}
  ${renderSection(ch.excluded, "excluded", "Deliberately skipped")}

  ${renderEnforced(ch)}

  <div class="empty">Nothing matches that filter.</div>

  <div class="footer-actions">
    <button class="btn danger" type="button" data-reset="${ch.slug}">Reset chapter</button>
    <span class="spacer"></span>
    <span style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint)">Saved on this device</span>
  </div>
</section>`;
}

function renderOverview() {
  const pre = out.preamble;
  const rules = pick(pre, "Rules");
  const build = pick(pre, "How this list was built");
  const moves = pick(pre, "Next Moves");

  const tiles = out.chapters
    .map((ch) => `<button class="tile" type="button" data-tile="${ch.slug}" data-accent="${ch.slug}">
      <span class="tl-no">Chapter ${ch.accent.numeral}</span>
      <span class="tl-name">${esc(ch.name)}</span>
      <span class="tl-meta">Patches ${esc(ch.meta.patch || "")} · lock ilvl ${esc(ch.meta.lock || "")}</span>
      <span class="tl-bar"><i data-tb></i></span>
      <span class="tl-count" data-tn>0 of 0 locked items done</span>
    </button>`)
    .join("\n    ");

  const ruleRows = rules.bullets
    .map((b) => `<li><span class="r-k">${esc(b.label || "")}</span><span class="r-v">${inline(b.text || "")}</span></li>`)
    .join("\n      ");

  const buildRows = build.bullets.map((b) => `<li>${inline(b.text)}</li>`).join("\n      ");

  const moveBlocks = moves.bullets
    .map((m, i) => {
      const bullets = m.bullets.length
        ? `<ul>${m.bullets.map((b) => `<li>${b.label ? `<strong>${inline(b.label)}</strong> — ` : ""}${inline(b.text)}</li>`).join("")}</ul>`
        : "";
      let jump = "";
      if (m.link) {
        const target = allItems.find((x) => x.title === m.link || x.title.startsWith(m.link));
        if (!target) throw new Error("Next move link not found: " + m.link);
        jump = `<button class="jump" type="button" data-target="${target.id}">Open that item</button>`;
      }
      const chips = m.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("");
      return `<div class="move">
        <div class="mv-no">Step ${i + 1}</div>
        <h3>${inline(m.title)}</h3>
        <span class="chips" style="margin-top:6px">${chips}</span>
        <p>${inline(m.gist)}</p>
        ${bullets}
        ${jump}
      </div>`;
    })
    .join("\n");

  return `<section class="page" data-page="overview" role="tabpanel" style="--accent:#5aa9d6;--accent-dim:#2c5f7a">
  <div class="hero">
    <div class="hero-art" style="--art:url('assets/arr.webp')"></div>
    <div class="eyebrow">Free trial · three expansions</div>
    <h2>Finish each realm completely before crossing into the next.</h2>
    <p class="lede">A Realm Reborn, Heavensward and Stormblood, each locked behind its own gates: story, flight, Deep Dungeons, beast tribes and a full set of tome gear. ${allItems.length} things to do, ${out.chapters.reduce((n, c) => n + c.mandatory.items.length, 0)} of them hard locks. Solo with NPCs everywhere the game allows.</p>
    <div class="totals">
      <div class="tot"><b data-tot="mandatory">0</b><span>locks cleared</span></div>
      <div class="tot"><b data-tot="optional">0</b><span>optional done</span></div>
      <div class="tot"><b data-tot="skipped">0</b><span>skipped on purpose</span></div>
    </div>
  </div>

  <div class="tiles">
    ${tiles}
  </div>

  <section class="window">
    <header><h3>Next moves</h3><span class="sub">start here</span></header>
    <div class="body"><div class="moves">
      ${moveBlocks}
    </div></div>
  </section>

  <section class="window">
    <header><h3>The rules</h3><span class="sub">what this list assumes</span></header>
    <div class="body"><ul class="rules">
      ${ruleRows}
    </ul></div>
  </section>

  <section class="window">
    <header><h3>How this list was built</h3><span class="sub">${allItems.length} items</span></header>
    <div class="body"><ul class="plain">
      ${buildRows}
    </ul></div>
  </section>

  <div class="footer-actions">
    <button class="btn danger" type="button" data-reset="all">Reset everything</button>
    <span class="spacer"></span>
    <span style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint)">Saved on this device</span>
  </div>
</section>`;
}

const allItems = [];
for (const ch of out.chapters) {
  for (const key of ["mandatory", "optional", "excluded"]) allItems.push(...ch[key].items);
}

const tabs = [
  `<button class="tab" type="button" role="tab" data-tab="overview" aria-selected="true">
      <span class="t-name">Overview</span>
    </button>`,
  ...out.chapters.map(
    (ch) => `<button class="tab" type="button" role="tab" data-tab="${ch.slug}" aria-selected="false">
      <span class="t-name"><span class="t-no">${ch.accent.numeral}</span>${esc(ch.meta.short || ch.name)}</span>
      <span class="t-count">0/${ch.mandatory.items.length}</span>
    </button>`
  ),
].join("\n    ");

const css = read("src/app.css");
const js = read("src/app.js");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(out.title)}</title>
<meta name="description" content="Free trial progression checklist for Final Fantasy XIV: A Realm Reborn, Heavensward and Stormblood, locked expansion by expansion.">
<meta name="theme-color" content="#0a0c0f">
<meta name="color-scheme" content="dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="FFXIV Checklist">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icons/icon-192.png">
<meta property="og:title" content="${esc(out.title)}">
<meta property="og:description" content="Every lock, in order — A Realm Reborn, Heavensward and Stormblood, solo with NPCs.">
<meta property="og:type" content="website">
<style>
${css}
</style>
</head>
<body>

<div class="top">
  <div class="top-bar-fill"></div>
  <div class="top-inner">
    <div class="brand">
      <svg class="sigil" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="cryg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#f2e6c6"/>
            <stop offset=".55" stop-color="#d8c79a"/>
            <stop offset="1" stop-color="#8a7a55"/>
          </linearGradient>
        </defs>
        <path class="cry" d="M16 1.5l6.2 8.1-2.4 12.6L16 30.5 12.2 22.2 9.8 9.6z" opacity=".95"/>
        <path d="M16 1.5l6.2 8.1-6.2 3.1-6.2-3.1z" fill="#fff8e2" opacity=".55"/>
        <path d="M9.8 9.6L16 12.7l6.2-3.1-2.4 12.6L16 30.5z" fill="#0a0c0f" opacity=".18"/>
      </svg>
      <h1><span class="pre">XIV</span> Progression Checklist</h1>
      <span class="tag">Free Trial</span>
    </div>
    <nav class="tabs" role="tablist" aria-label="Chapters">
    ${tabs}
    </nav>
  </div>
</div>

<main>
${renderOverview()}
${out.chapters.map(renderChapterPage).join("\n")}
</main>

<div class="saved" id="saved" role="status" aria-live="polite"></div>
<script>
${js}
</script>
</body>
</html>
`;

writeFileSync(join(root, "index.html"), html);

/* ------------------------------------------------------------------ */
/* service worker + manifest                                           */
/* ------------------------------------------------------------------ */

const hash = createHash("sha1").update(html).digest("hex").slice(0, 10);
const assets = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  ...out.chapters.map((ch) => `./assets/${ch.slug}.webp`),
  "./assets/icons/icon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
];

const sw = `/* generated by build.mjs — cache ${hash} */
const CACHE = "ffxiv-checklist-${hash}";
const ASSETS = ${JSON.stringify(assets, null, 2)};

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put("./index.html", copy));
        return res;
      }).catch(() => caches.match("./index.html").then((r) => r || caches.match("./")))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
`;
writeFileSync(join(root, "sw.js"), sw);

const manifest = {
  name: "FFXIV Progression Checklist",
  short_name: "FFXIV Checklist",
  description: "Free trial progression checklist for A Realm Reborn, Heavensward and Stormblood.",
  start_url: "./",
  scope: "./",
  display: "standalone",
  orientation: "portrait",
  background_color: "#0a0c0f",
  theme_color: "#0a0c0f",
  icons: [
    { src: "assets/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "assets/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "assets/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};
writeFileSync(join(root, "manifest.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

const counts = out.chapters.map(
  (c) => `${c.name}: ${c.mandatory.items.length}M/${c.optional.items.length}O/${c.excluded.items.length}X`
);
console.log(`items: ${allItems.length}  (${counts.join(", ")})`);
console.log(`index.html ${(html.length / 1024).toFixed(1)} kB · cache ${hash}`);
