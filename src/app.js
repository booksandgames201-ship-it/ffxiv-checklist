/* FFXIV Progression Checklist — behaviour
   Ticks, notes, filters, search and tab routing. No dependencies. */

(function () {
  "use strict";

  var KEY = "ffxiv-checklist:v1";
  var state = load();

  /* ---------- storage ---------- */

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return { ticks: {}, notes: {} };
      var p = JSON.parse(raw);
      return {
        ticks: p && typeof p.ticks === "object" && p.ticks ? p.ticks : {},
        notes: p && typeof p.notes === "object" && p.notes ? p.notes : {}
      };
    } catch (e) {
      return { ticks: {}, notes: {} };
    }
  }

  var saveTimer = null;
  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) { /* private mode: keep going, just not persisted */ }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(write, 180);
  }
  // Ticks are written straight away: a phone tab can be swiped away in
  // less time than a debounce, and losing a tick reads as a broken app.
  function saveNow() {
    clearTimeout(saveTimer);
    write();
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("saved");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1400);
  }

  /* ---------- elements ---------- */

  var pages = Array.prototype.slice.call(document.querySelectorAll(".page[data-page]"));
  var chapterPages = pages.filter(function (p) { return p.dataset.page !== "overview"; });
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab"));
  var top = document.querySelector(".top");
  var topFill = document.querySelector(".top-bar-fill");

  /* ---------- nav height for sticky toolbar ---------- */

  function measureNav() {
    if (!top) return;
    var h = Math.round(top.getBoundingClientRect().height);
    document.documentElement.style.setProperty("--nav-h", h + "px");
  }
  measureNav();
  window.addEventListener("resize", measureNav);
  if (window.ResizeObserver && top) new ResizeObserver(measureNav).observe(top);

  /* ---------- counts ---------- */

  function chapterStats(page) {
    var out = { mandatory: { d: 0, t: 0 }, optional: { d: 0, t: 0 }, excluded: { d: 0, t: 0 } };
    var items = page.querySelectorAll(".item");
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var k = it.dataset.kind;
      if (!out[k]) continue;
      out[k].t++;
      if (it.classList.contains("is-done")) out[k].d++;
    }
    return out;
  }

  function recount() {
    var g = { m: { d: 0, t: 0 }, o: { d: 0, t: 0 }, x: { d: 0, t: 0 } };

    chapterPages.forEach(function (page) {
      var key = page.dataset.page;
      var s = chapterStats(page);

      setText(page, '[data-n="mandatory"]', s.mandatory.d + "/" + s.mandatory.t);
      setText(page, '[data-n="optional"]', s.optional.d + "/" + s.optional.t);
      setText(page, '[data-n="excluded"]', s.excluded.d + "/" + s.excluded.t);

      setWidth(page, '[data-bar="mandatory"]', pct(s.mandatory));
      setWidth(page, '[data-bar="optional"]', pct(s.optional));
      setWidth(page, '[data-bar="excluded"]', pct(s.excluded));

      setText(page, '[data-sec="mandatory"]', s.mandatory.d + " / " + s.mandatory.t + " done");
      setText(page, '[data-sec="optional"]', s.optional.d + " / " + s.optional.t + " done");
      setText(page, '[data-sec="excluded"]', s.excluded.d + " / " + s.excluded.t + " marked");

      var tab = tabs.filter(function (t) { return t.dataset.tab === key; })[0];
      if (tab) {
        setText(tab, ".t-count", s.mandatory.d + "/" + s.mandatory.t);
        tab.dataset.done = s.mandatory.t > 0 && s.mandatory.d === s.mandatory.t ? "yes" : "no";
      }

      var tile = document.querySelector('[data-tile="' + key + '"]');
      if (tile) {
        setText(tile, '[data-tn]', s.mandatory.d + " of " + s.mandatory.t + " locked items done");
        setWidth(tile, '[data-tb]', pct(s.mandatory));
      }

      g.m.d += s.mandatory.d; g.m.t += s.mandatory.t;
      g.o.d += s.optional.d; g.o.t += s.optional.t;
      g.x.d += s.excluded.d; g.x.t += s.excluded.t;
    });

    setText(document, '[data-tot="mandatory"]', g.m.d);
    setText(document, '[data-tot="optional"]', g.o.d);
    setText(document, '[data-tot="skipped"]', g.x.d);
    if (topFill) topFill.style.width = pct(g.m) + "%";

    applyFilters();
  }

  function pct(o) { return o.t ? Math.round((o.d / o.t) * 100) : 0; }

  function setText(root, sel, txt) {
    var el = root.querySelector(sel);
    if (el) el.textContent = txt;
  }
  function setWidth(root, sel, w) {
    var el = root.querySelector(sel);
    if (el) el.style.width = w + "%";
  }

  /* ---------- filters ---------- */

  var filter = { kind: "all", access: "any", left: false, q: "" };

  function applyFilters() {
    chapterPages.forEach(function (page) {
      var shown = 0;
      var items = page.querySelectorAll(".item");
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var ok = true;
        if (filter.kind !== "all" && it.dataset.kind !== filter.kind) ok = false;
        if (ok && filter.access === "solo" && it.dataset.access !== "solo") ok = false;
        if (ok && filter.access === "group" && it.dataset.access !== "queue" && it.dataset.access !== "mixed") ok = false;
        if (ok && filter.left && it.classList.contains("is-done")) ok = false;
        if (ok && filter.q && (it.dataset.search || "").indexOf(filter.q) === -1) ok = false;
        it.hidden = !ok;
        if (ok) shown++;
      }

      page.querySelectorAll(".section").forEach(function (sec) {
        var any = sec.querySelector(".item:not([hidden])");
        sec.hidden = !any;
      });

      page.classList.toggle("is-empty", shown === 0);
    });
  }

  function setKind(kind) {
    filter.kind = kind;
    document.querySelectorAll('[data-fk]').forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.fk === kind ? "true" : "false");
    });
    applyFilters();
  }

  function setAccess(access) {
    filter.access = access;
    document.querySelectorAll('[data-fa]').forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.fa === access ? "true" : "false");
    });
    applyFilters();
  }

  /* ---------- routing ---------- */

  function showTab(name, opts) {
    if (!name) name = "overview";
    if (!pages.some(function (p) { return p.dataset.page === name; })) name = "overview";
    pages.forEach(function (p) {
      p.classList.toggle("is-active", p.dataset.page === name);
    });
    tabs.forEach(function (t) {
      var on = t.dataset.tab === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (!opts || opts.keepScroll !== true) window.scrollTo(0, 0);
    measureNav();
  }

  function currentPage() {
    return pages.filter(function (p) { return p.classList.contains("is-active"); })[0] || pages[0];
  }

  function route() {
    var h = (location.hash || "").replace(/^#/, "");
    showTab(h || "overview");
  }

  window.addEventListener("hashchange", route);

  /* ---------- ticks ---------- */

  function setDone(item, done, silent) {
    var id = item.dataset.id;
    item.classList.toggle("is-done", done);
    var tick = item.querySelector(".tick");
    if (tick) tick.setAttribute("aria-checked", done ? "true" : "false");
    if (done) state.ticks[id] = Date.now();
    else delete state.ticks[id];
    saveNow();
    if (!silent) recount();
  }

  /* ---------- notes ---------- */
  /* ---------- notes ---------- */

  function note(el) {
    var item = el.closest(".item");
    var id = item.dataset.id;
    var v = el.value;
    if (v.trim()) { state.notes[id] = v; item.classList.add("has-note"); }
    else { delete state.notes[id]; item.classList.remove("has-note"); }
    save();
  }

  /* ---------- expand ---------- */

  function setOpen(item, open) {
    item.classList.toggle("is-open", open);
    var btn = item.querySelector(".open");
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  /* ---------- wiring ---------- */

  document.addEventListener("click", function (e) {
    var tick = e.target.closest(".tick");
    if (tick) {
      var item = tick.closest(".item");
      setDone(item, !item.classList.contains("is-done"));
      return;
    }

    var open = e.target.closest(".open");
    if (open) {
      var it = open.closest(".item");
      setOpen(it, !it.classList.contains("is-open"));
      return;
    }

    // tapping the caret or the row edge also expands, but never ticks
    var row = e.target.closest(".item-row");
    if (row && !e.target.closest(".tick")) {
      var rowItem = row.closest(".item");
      setOpen(rowItem, !rowItem.classList.contains("is-open"));
      return;
    }

    var tab = e.target.closest(".tab");
    if (tab) {
      location.hash = tab.dataset.tab;
      return;
    }

    var tile = e.target.closest(".tile");
    if (tile) {
      location.hash = tile.dataset.tile;
      return;
    }

    var fk = e.target.closest("[data-fk]");
    if (fk) {
      var k = fk.dataset.fk;
      setKind(filter.kind === k && k !== "all" ? "all" : k);
      return;
    }

    var fa = e.target.closest("[data-fa]");
    if (fa) {
      var a = fa.dataset.fa;
      setAccess(filter.access === a ? "any" : a);
      return;
    }

    var lf = e.target.closest("[data-left]");
    if (lf) {
      filter.left = !filter.left;
      lf.setAttribute("aria-pressed", filter.left ? "true" : "false");
      applyFilters();
      return;
    }

    var jump = e.target.closest(".jump");
    if (jump) {
      var id = jump.dataset.target;
      var target = document.querySelector('.item[data-id="' + id + '"]');
      if (!target) return;
      var page = target.closest(".page");
      filter.kind = "all"; filter.access = "any"; filter.left = false; filter.q = "";
      resetToolbar();
      location.hash = page.dataset.page;
      setOpen(target, true);
      setTimeout(function () {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
      return;
    }

    var reset = e.target.closest("[data-reset]");
    if (reset) { doReset(reset.dataset.reset); return; }
  });

  document.addEventListener("input", function (e) {
    var input = e.target.closest(".search input");
    if (!input) return;
    filter.q = input.value.trim().toLowerCase();
    input.closest(".search").classList.toggle("has-q", input.value.length > 0);
    applyFilters();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var active = document.activeElement;
      if (active && active.classList && active.classList.contains("search-input")) {
        active.value = ""; active.blur();
        filter.q = "";
        active.closest(".search").classList.remove("has-q");
        applyFilters();
      }
    }
  });

  document.addEventListener("click", function (e) {
    var clear = e.target.closest(".search .clear");
    if (!clear) return;
    var wrap = clear.closest(".search");
    var input = wrap.querySelector("input");
    input.value = "";
    wrap.classList.remove("has-q");
    filter.q = "";
    applyFilters();
    input.focus();
  });

  document.addEventListener("input", function (e) {
    var ta = e.target.closest(".note-wrap textarea");
    if (!ta) return;
    note(ta);
  });

  function resetToolbar() {
    document.querySelectorAll(".search").forEach(function (s) {
      var i = s.querySelector("input");
      if (i) i.value = "";
      s.classList.remove("has-q");
    });
    setKind("all");
    setAccess("any");
  }

  /* ---------- reset ---------- */

  var armed = null;
  function doReset(scope) {
    var btn = armed === scope ? document.querySelector('[data-reset="' + scope + '"]') : null;
    if (!btn) {
      armed = scope;
      var b = document.querySelectorAll('[data-reset="' + scope + '"]');
      b.forEach(function (x) {
        x.dataset.label = x.textContent;
        x.textContent = "Tap again to confirm";
        x.classList.add("confirm");
      });
      setTimeout(function () {
        if (armed === scope) { armed = null; restoreResetLabels(); }
      }, 4000);
      return;
    }

    var ids = [];
    if (scope === "all") {
      document.querySelectorAll(".item").forEach(function (i) { ids.push([i, true]); });
      state.ticks = {};
      state.notes = {};
      document.querySelectorAll(".note-wrap textarea").forEach(function (t) { t.value = ""; });
      document.querySelectorAll(".item").forEach(function (i) { i.classList.remove("has-note"); });
    } else {
      var page = document.querySelector('.page[data-page="' + scope + '"]');
      if (page) page.querySelectorAll(".item").forEach(function (i) {
        delete state.ticks[i.dataset.id];
        delete state.notes[i.dataset.id];
        i.classList.remove("has-note");
        var t = i.querySelector("textarea");
        if (t) t.value = "";
      });
    }
    document.querySelectorAll(".item").forEach(function (i) {
      i.classList.toggle("is-done", !!state.ticks[i.dataset.id]);
      var tk = i.querySelector(".tick");
      if (tk) tk.setAttribute("aria-checked", state.ticks[i.dataset.id] ? "true" : "false");
    });
    saveNow();
    recount();
    armed = null;
    restoreResetLabels();
    toast("Progress cleared");
  }

  function restoreResetLabels() {
    document.querySelectorAll("[data-reset]").forEach(function (x) {
      if (x.dataset.label) {
        x.textContent = x.dataset.label;
        delete x.dataset.label;
      }
      x.classList.remove("confirm");
    });
  }

  /* ---------- boot ---------- */

  document.querySelectorAll(".item").forEach(function (item) {
    var id = item.dataset.id;
    if (state.ticks[id]) {
      item.classList.add("is-done");
      var tick = item.querySelector(".tick");
      if (tick) tick.setAttribute("aria-checked", "true");
    }
    var ta = item.querySelector("textarea");
    if (ta) {
      if (state.notes[id]) {
        ta.value = state.notes[id];
        item.classList.add("has-note");
      }
    }
  });

  if (!location.hash) history.replaceState(null, "", "#overview");
  route();
  recount();

  /* service worker: offline after the first visit */
  var secureOrigin =
    location.protocol === "https:" ||
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if ("serviceWorker" in navigator && secureOrigin) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
