/* Garden: a painted paradise that follows the clock, with live whatchadoin to-dos and sticky notes.
   Served by ../hub/server.mjs (Plash shows http://127.0.0.1:4377). ?still=1&hour=H draws one frame. */
(() => {
  const q = new URLSearchParams(location.search);
  const STILL = q.has("still"), FIXED = q.has("hour") ? parseFloat(q.get("hour")) : null;
  const TOKEN = document.querySelector('meta[name="hub-token"]')?.content || "";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const hourNow = () => { if (FIXED !== null) return FIXED; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  let W = innerWidth, H = innerHeight;
  if (STILL) document.body.classList.add("still");

  // ---------- time of day: which painting, and how much of the next ----------
  const SEQ = [[0, "night"], [4.5, "night"], [6, "dawn"], [7.5, "day"], [16.5, "day"], [18, "dusk"], [19.5, "night"], [24, "night"]];
  const imgs = Object.fromEntries([...document.querySelectorAll(".art img")].map((i) => [i.dataset.k, i]));
  function blend(h) {
    let i = 0; while (SEQ[i + 1][0] <= h) i++;
    const [h0, a] = SEQ[i], [h1, b] = SEQ[i + 1];
    return { a, b, t: h1 === h0 ? 0 : (h - h0) / (h1 - h0) };
  }
  let dominant = "";
  function paintTime() {
    const { a, b, t } = blend(hourNow());
    for (const [k, el] of Object.entries(imgs)) {
      el.style.zIndex = k === b ? 2 : k === a ? 1 : 0;
      el.style.opacity = k === a ? 1 : k === b && a !== b ? t.toFixed(3) : 0;
    }
    const d = t < 0.5 || a === b ? a : b;
    if (d !== dominant) { dominant = d; buildSamples(); }
  }

  // ---------- what sits behind the cards: the painting, softened like the glass blur ----------
  const small = document.createElement("canvas"), sctx = small.getContext("2d", { willReadFrequently: true });
  let waterPts = [];
  function coverDraw(ctx, img, w, h) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.03;
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  function buildSamples() {
    const img = imgs[dominant];
    if (!img.complete || !img.naturalWidth) { img.onload = buildSamples; return; }
    small.width = Math.ceil(W / 16); small.height = Math.ceil(H / 16); // 1 px here ≈ the 16 px glass blur
    coverDraw(sctx, img, small.width, small.height);
    // river pixels (blue-green water, lower half) for the shimmer
    const big = document.createElement("canvas"); big.width = 320; big.height = Math.round(320 * H / W);
    const bctx = big.getContext("2d"); coverDraw(bctx, img, big.width, big.height);
    const px = bctx.getImageData(0, 0, big.width, big.height).data; waterPts = [];
    for (let y = Math.floor(big.height * 0.55); y < big.height; y++) for (let x = 0; x < big.width; x++) {
      const i = (y * big.width + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
      if (b > 130 && b > g && g > r + 20) waterPts.push([x / big.width * W, y / big.height * H]); // bright blue-green = water
    }
    guard();
  }

  // ---------- WCAG AA: words light or dark, and the lightest glass that keeps 4.5:1 ----------
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function guard() {
    if (!small.width) return;
    const samples = [];
    for (const el of document.querySelectorAll(".glass")) {
      if (!el.offsetParent && getComputedStyle(el).display === "none") continue;
      const r = el.getBoundingClientRect(); if (!r.width) continue;
      const x0 = Math.max(0, Math.floor(r.left / 16)), y0 = Math.max(0, Math.floor(r.top / 16));
      const w = Math.min(small.width - x0, Math.ceil(r.width / 16)), h = Math.min(small.height - y0, Math.ceil(r.height / 16));
      if (w <= 0 || h <= 0) continue;
      const d = sctx.getImageData(x0, y0, w, h).data;
      for (let i = 0; i < d.length; i += 4) samples.push([d[i], d[i + 1], d[i + 2]]);
    }
    if (!samples.length) return;
    const sets = [
      { ink: [244, 246, 252], mute: [214, 221, 236], scrim: [12, 18, 38] },
      { ink: [16, 26, 40], mute: [48, 62, 80], scrim: [250, 250, 246] },
    ];
    let best = null;
    for (const s of sets) {
      let a = 0.15, worst = 0; // a little glass always, so cards read as cards
      for (; a <= 0.92; a += 0.04) {
        worst = Infinity;
        for (const c of samples) { const bg = mix(c, s.scrim, a); worst = Math.min(worst, contrast(s.ink, bg), contrast(s.mute, bg)); }
        if (worst >= 4.5) break;
      }
      if (!best || a < best.a) best = { ...s, a: Math.min(a, 0.92), worst };
    }
    const st = document.documentElement.style, rgb = (c, al = 1) => `rgba(${c.map(Math.round).join(",")},${al})`;
    st.setProperty("--ink", rgb(best.ink)); st.setProperty("--mute", rgb(best.mute));
    st.setProperty("--line", rgb(best.mute, 0.32)); st.setProperty("--scrim", rgb(best.scrim, best.a.toFixed(2)));
    document.body.dataset.audit = JSON.stringify({ hour: +hourNow().toFixed(2), image: dominant, ink: lum(best.ink) > 0.4 ? "light" : "dark", glass: +best.a.toFixed(2), worst: +best.worst.toFixed(2) });
  }

  // ---------- the one thing + ayah (data.js, rewritten by render.py) ----------
  function words() {
    const d = window.WALL || {}, a = d.ayah || {}, ed = TOKEN ? ` class="%s editable" contenteditable="true" spellcheck="false" title="Click to change"` : ` class="%s"`;
    if (document.activeElement?.closest?.("#words")) return; // don't rewrite what you're typing
    $("words").innerHTML = `<div class="label">Today&rsquo;s one thing</div><div${ed.replace("%s", "focus")} data-k="focus">${esc(d.focus)}</div><div${ed.replace("%s", "why")} data-k="why">${esc(d.why)}</div>`
      + (d.countdowns || []).map((c) => `<div class="row"><span>${esc(c.label)}</span><b>${esc(c.when)}</b></div>`).join("")
      + (a.ar ? `<div class="ar">${esc(a.ar)}</div><div class="en">${esc(a.en)}</div><div class="ref">${esc(a.ref)}</div>` : "");
    requestAnimationFrame(fitTitle);
  }

  // the one thing stays on one line: its size steps down until it fits the card
  function fitTitle() {
    const t = document.querySelector("#words .focus"); if (!t) return;
    t.style.fontSize = ""; let size = 50;
    while (t.scrollWidth > t.clientWidth + 1 && size > 30) { size -= 2; t.style.fontSize = size + "px"; }
  }
  // today's one thing: click, type, Return (or click away) saves it to focus.json through the hub
  $("words").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.k) { e.preventDefault(); e.target.blur(); } });
  $("words").addEventListener("focusout", async (e) => {
    const k = e.target.dataset?.k; if (!k) return;
    const v = e.target.innerText.replace(/\s+/g, " ").trim(), d = window.WALL || {};
    if (!v) { e.target.innerText = d[k] || ""; return; }
    if (v === d[k]) return;
    try { await api("focus", { [k]: v }); d[k] = v; guard(); } catch { toast("Couldn't save that"); e.target.innerText = d[k] || ""; }
  });

  // ---------- live whatchadoin: now/next, to-do, sticky notes ----------
  let S = null;
  const api = async (path, body) => {
    const r = await fetch("/api/" + path, { method: body ? "POST" : "GET", headers: { "x-hub-token": TOKEN, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 403) { // stale page after a hub update: reload once to get the current key, never in a loop
      const last = +sessionStorage.getItem("garden-reload") || 0;
      if (Date.now() - last > 60000) { sessionStorage.setItem("garden-reload", Date.now()); location.reload(); }
      else toast("The hub refused this page; check that it is running");
      throw new Error("token");
    }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    return r.json();
  };
  const toast = (m) => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); };
  async function refresh() {
    if (!TOKEN) { for (const id of ["now", "gist", "todo", "stickies"]) $(id).style.display = "none"; guard(); return; }
    try {
      const next = await api("state"), was = S ? JSON.stringify(S) : "";
      S = next;
      for (const id of ["now", "gist", "todo"]) $(id).style.display = S.whatchadoin === false ? "none" : "";
      fitColumns(); fitTitle(); renderNow();
      if (JSON.stringify(next) !== was) { renderTasks(); renderGist(); renderStickies(); } // untouched DOM keeps hover and "Delete?" state
      guard();
    } catch { toast("Can't reach whatchadoin right now"); }
  }
  const fmt = (m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  // the columns step aside for desktop widgets: the left one narrows, the right one starts below them
  function fitColumns() {
    const ws = widgetRects(), L = document.querySelector(".col.left"), R = document.querySelector(".col.right");
    if (!L || !R || document.body.classList.contains("portrait")) return;
    const lb = L.getBoundingClientRect();
    const leftHits = ws.filter((w) => w.left < lb.left + 420 + 16 && w.right > lb.left && w.bottom > lb.top && w.top < lb.bottom);
    L.style.width = leftHits.length ? Math.max(300, Math.min(420, Math.min(...leftHits.map((w) => w.left)) - lb.left - 16)) + "px" : "";
    const rx = W - 52 - 340;
    const rightHits = ws.filter((w) => w.right > rx - 16 && w.left < W - 52 && w.top < H * 0.6);
    R.style.top = Math.max(252, ...rightHits.map((w) => w.bottom + 16)) + "px";
  }
  let nowKey = "";
  function renderNow() {
    const mins = Math.floor(hourNow() * 60), bl = S.blocks || [];
    const key = JSON.stringify([mins, bl]);
    if (key === nowKey) return; // nothing changed: keep scroll, hover and ticks as they are
    nowKey = key;
    const keep = $("now").querySelector(".steps")?.scrollTop || 0;
    requestAnimationFrame(() => { const st = $("now").querySelector(".steps"); if (st) st.scrollTop = keep; });
    const now = bl.find((b) => b.start <= mins && mins < b.end), next = bl.find((b) => b.start > mins);
    const el = $("now");
    if (!now) {
      el.className = "glass now";
      el.innerHTML = next ? `<div class="label">Next</div><div class="title"><div class="name">${esc(next.name)}</div></div><div class="meta">at ${fmt(next.start)} · in ${next.start - mins} min</div>`
        : `<div class="label">Today</div><div class="title"><div class="name">Day complete</div></div>`;
      return;
    }
    el.className = "glass now" + (now.done ? " done" : ""); el.dataset.id = now.id;
    const left = now.end - mins, pct = Math.round((mins - now.start) / (now.end - now.start) * 100);
    el.innerHTML = `<div class="head"><span class="label">Now</span><span class="meta">${fmt(now.start)} – ${fmt(now.end)}</span></div>`
      + `<div class="title"><div class="name">${esc(now.name)}</div><button class="tick" data-habit="${esc(now.id)}" title="Mark the habit done"></button></div>`
      + `<div class="bar"><i style="width:${pct}%"></i></div><div class="meta">${left} min left${next ? ` · then ${esc(next.name)} at ${fmt(next.start)}` : ""}</div>`
      + (now.steps.length ? `<ul class="steps">${now.steps.map((st) => `<li class="${st.done ? "done" : ""}"><button class="tick" data-step="${esc(st.label)}" title="Tick this step"></button><span>${esc(st.text)}</span></li>`).join("")}</ul>` : "");
  }
  function renderGist() {
    const mins = Math.floor(hourNow() * 60), g = S.gist || [], sc = S.score || {};
    $("gscore").textContent = `${sc.done || 0} of ${sc.total || g.length} done`;
    const timed = g.filter((h) => h.start != null).sort((a, b) => a.start - b.start), any = g.filter((h) => h.start == null);
    const row = (h) => `<li class="${h.done ? "done" : ""}${h.start != null && h.start <= mins && mins < h.end ? " cur" : ""}" data-id="${esc(h.id)}">`
      + `<span class="t">${h.start != null ? fmt(h.start) : "Anytime"}</span><span>${esc(h.name)}</span><span class="sp">${h.steps ? `${h.stepsDone}/${h.steps}` : ""}</span>`
      + `<button class="tick" title="Mark done"></button></li>`;
    const list = $("glist"), keep = list.scrollTop;
    list.innerHTML = timed.map(row).join("") + any.map(row).join("");
    const cur = list.querySelector(".cur");
    if (cur && !list.dataset.scrolled) { list.scrollTop = cur.offsetTop - list.offsetTop - 40; list.dataset.scrolled = "1"; } else list.scrollTop = keep;
  }
  // ticks on the current habit, its steps, and the Daily Gist (all through the whatchadoin MCP)
  $("now").addEventListener("click", async (e) => {
    const t = e.target.closest(".tick"); if (!t) return;
    const id = $("now").dataset.id;
    t.closest("li, .now").classList.toggle("done");
    try { t.dataset.step ? await api("habit/step", { id, step: t.dataset.step }) : await api("habit/toggle", { id }); nowKey = ""; await refresh(); }
    catch { toast("Couldn't update that habit"); refresh(); }
  });
  $("glist").addEventListener("click", async (e) => {
    const t = e.target.closest(".tick"); if (!t) return;
    const li = t.closest("li"); li.classList.toggle("done");
    try { await api("habit/toggle", { id: li.dataset.id }); await refresh(); } catch { toast("Couldn't update that habit"); refresh(); }
  });
  function renderTasks() {
    const list = (S.tasks || []).slice().sort((a, b) => a.done - b.done);
    $("count").textContent = `${list.filter((t) => !t.done).length} open`;
    $("tasks").innerHTML = list.map((t) => `<li class="${t.done ? "done" : ""}" data-id="${esc(t.id)}"><button class="tick" title="Done"></button><span>${esc(t.name)}</span><button class="x" title="Delete">×</button></li>`).join("");
  }
  $("add").addEventListener("keydown", async (e) => {
    if (e.key !== "Enter" || !e.target.value.trim()) return;
    const name = e.target.value.trim(); e.target.value = "";
    try { await api("tasks", { name }); await refresh(); } catch { toast("Couldn't add that task"); e.target.value = name; }
  });
  // destructive actions need a second click within 3 s
  function confirmClick(btn, fn) {
    if (btn.dataset.arm) { delete btn.dataset.arm; btn.textContent = "×"; return fn(); }
    btn.dataset.arm = "1"; btn.textContent = "Delete?"; btn.style.opacity = 1;
    setTimeout(() => { delete btn.dataset.arm; btn.textContent = "×"; btn.style.opacity = ""; }, 3000);
  }
  $("tasks").addEventListener("click", async (e) => {
    const li = e.target.closest("li"); if (!li) return;
    if (e.target.classList.contains("tick")) {
      li.classList.toggle("done");
      try { await api("tasks/toggle", { id: li.dataset.id }); await refresh(); } catch { toast("Couldn't update that task"); refresh(); }
    } else if (e.target.classList.contains("x")) {
      confirmClick(e.target, async () => { try { await api("tasks/delete", { id: li.dataset.id }); await refresh(); } catch { toast("Couldn't delete that task"); } });
    }
  });
  // ---------- sticky notes (desktop only), Manifest-style: drag on empty space to make one,
  // drag the top bar to move, the corner to resize; everything snaps to a 16 px grid ----------
  const GRID = 16, snap = (v) => Math.round(v / GRID) * GRID, board = $("stickies");
  // obstacles for notes: the cards, plus macOS desktop widgets on this screen (from the hub)
  const widgetRects = () => {
    const sc = (S?.zones || []).find((z) => z.w === W && Math.abs(z.h - H) <= 2);
    return (sc?.rects || []).map((r) => ({ left: r.x - 10, top: r.y - 10, right: r.x + r.w + 10, bottom: r.y + r.h + 10 }));
  };
  const cards = () => [...[...document.querySelectorAll(".glass")].map((e) => e.getBoundingClientRect()), ...widgetRects()];
  const hits = (r) => cards().some((c) => r.x < c.right && r.x + r.w > c.left && r.y < c.bottom && r.y + r.h > c.top);
  const inView = (r) => ({ ...r, x: Math.max(16, Math.min(W - r.w - 16, r.x)), y: Math.max(16, Math.min(H - r.h - 16, r.y)) });
  const TINTS = ["#FFF4C2", "#E3F3D9", "#E6E4FA", "#FDE2D8"];
  function noteEl(n, i) {
    const el = document.createElement("div");
    el.className = "note"; el.dataset.id = n.id;
    Object.assign(el.style, { left: n.x + "px", top: n.y + "px", width: n.w + "px", height: n.h + "px", background: TINTS[i % TINTS.length] });
    el.innerHTML = `<div class="bar"><span>–</span><button class="x" title="Delete">×</button></div><div class="body" contenteditable="true" spellcheck="false"></div><i class="grip"></i>`;
    el.querySelector(".body").innerText = n.text || "";
    return el;
  }
  // a note that a card now covers (layout change, smaller screen) slides to the nearest open spot and stays there
  let placed = []; // notes already laid out in this pass, so two notes never land on the same spot
  const hitsAll = (r) => hits(r) || placed.some((p) => r.x < p.x + p.w + 12 && r.x + r.w + 12 > p.x && r.y < p.y + p.h + 12 && r.y + r.h + 12 > p.y);
  function freeSpot(n) {
    if (!hitsAll(n)) return null;
    // the nearest open spot anywhere on screen (a grid scan), so a crowded middle never hides a note
    let best = null, bestD = Infinity;
    for (let y = 16; y <= H - n.h - 16; y += GRID) for (let x = 16; x <= W - n.w - 16; x += GRID) {
      const d = (x - n.x) ** 2 + (y - n.y) ** 2;
      if (d < bestD && !hitsAll({ ...n, x, y })) { best = { ...n, x, y }; bestD = d; }
    }
    return best;
  }
  function renderStickies() {
    if (document.activeElement?.closest?.(".note") || board.dataset.busy) return; // never re-render under the cursor
    // shown clear of the cards on this screen, but never saved: a different screen size must not rearrange your board
    placed = [];
    board.replaceChildren(...(S.stickies || []).map((n, i) => { const at = { ...n, ...(freeSpot(inView(n)) || {}) }; placed.push(at); return noteEl(at, i); }));
    placed = [];
  }
  const save = async (path, body) => { try { const r = await api(path, body); return r; } catch { toast("Couldn't save that note"); } };
  // drag on empty space = new note
  let draft = null;
  document.addEventListener("pointerdown", (e) => {
    if (!TOKEN || e.button !== 0 || e.target.closest(".glass, .note, .toast")) return;
    document.activeElement?.blur?.(); // finish any note being typed in
    e.preventDefault(); // no text selection or native image drag
    draft = { x0: e.clientX, y0: e.clientY, el: document.createElement("div") };
    draft.el.className = "draft"; board.appendChild(draft.el); document.body.classList.add("gridding");
  });
  // move / resize existing notes
  let act = null;
  board.addEventListener("pointerdown", (e) => {
    const note = e.target.closest(".note"); if (!note || e.target.classList.contains("x")) return;
    const mode = e.target.classList.contains("grip") ? "size" : e.target.closest(".bar") ? "move" : null; if (!mode) return;
    e.preventDefault(); e.stopPropagation();
    const r = note.getBoundingClientRect();
    act = { note, mode, sx: e.clientX, sy: e.clientY, r: { x: r.left, y: r.top, w: r.width, h: r.height } };
    board.dataset.busy = "1"; document.body.classList.add("gridding"); note.classList.add("lifted");
  });
  document.addEventListener("pointermove", (e) => {
    if (draft) {
      const x = snap(Math.min(draft.x0, e.clientX)), y = snap(Math.min(draft.y0, e.clientY));
      Object.assign(draft.el.style, { left: x + "px", top: y + "px", width: snap(Math.abs(e.clientX - draft.x0)) + "px", height: snap(Math.abs(e.clientY - draft.y0)) + "px" });
    } else if (act) {
      const dx = e.clientX - act.sx, dy = e.clientY - act.sy, r = act.r;
      const n = act.mode === "move" ? inView({ ...r, x: snap(r.x + dx), y: snap(r.y + dy) }) : { ...r, w: Math.max(144, snap(r.w + dx)), h: Math.max(112, snap(r.h + dy)) };
      Object.assign(act.note.style, { left: n.x + "px", top: n.y + "px", width: n.w + "px", height: n.h + "px" });
      act.note.classList.toggle("blocked", hits(n));
    }
  });
  document.addEventListener("pointerup", async (e) => {
    document.body.classList.remove("gridding");
    if (draft) {
      const el = draft.el, r = { x: parseInt(el.style.left) || 0, y: parseInt(el.style.top) || 0, w: parseInt(el.style.width) || 0, h: parseInt(el.style.height) || 0 };
      el.remove(); draft = null;
      const n = inView({ ...r, w: Math.max(176, r.w), h: Math.max(144, r.h) });
      if (r.w < 24 && r.h < 24 && e.detail < 2) return; // a plain click on the garden does nothing
      if (hits(n)) return toast("Notes stay off the cards; try an open spot");
      const made = await save("stickies", { text: "", ...n });
      if (made) { S.stickies.push(made); renderStickies(); setTimeout(() => board.querySelector(`[data-id="${made.id}"] .body`)?.focus(), 30); }
    } else if (act) {
      const { note } = act, r = note.getBoundingClientRect(); note.classList.remove("lifted");
      const n = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
      if (hits(n)) { Object.assign(note.style, { left: act.r.x + "px", top: act.r.y + "px", width: act.r.w + "px", height: act.r.h + "px" }); note.classList.remove("blocked"); toast("Notes stay off the cards"); }
      else { const done = await save("stickies/edit", { id: note.dataset.id, ...n }); if (done) Object.assign(S.stickies.find((s) => s.id === done.id) || {}, done); }
      act = null; delete board.dataset.busy;
    }
  });
  document.addEventListener("pointercancel", () => {
    document.body.classList.remove("gridding");
    if (draft) { draft.el.remove(); draft = null; }
    if (act) { const r = act.r; Object.assign(act.note.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); act.note.classList.remove("lifted", "blocked"); act = null; delete board.dataset.busy; }
  });
  // text saves as you type (0.6 s after the last key) and again when you leave the note
  const timers = {};
  async function saveText(body) {
    const note = body.closest(".note"), id = note.dataset.id, text = body.innerText.trim(), mine = S.stickies.find((s) => s.id === id);
    clearTimeout(timers[id]);
    if (mine && text !== (mine.text || "")) { mine.text = text; await save("stickies/edit", { id, text }); }
  }
  board.addEventListener("input", (e) => { const body = e.target.closest?.(".body"); if (!body) return; const id = body.closest(".note").dataset.id; clearTimeout(timers[id]); timers[id] = setTimeout(() => saveText(body), 600); });
  board.addEventListener("focusout", async (e) => {
    const body = e.target.closest?.(".body"); if (!body) return;
    const id = body.closest(".note").dataset.id;
    if (!body.innerText.trim() && !(S.stickies.find((s) => s.id === id)?.text)) { // never written: no empty notes left behind
      if (await save("stickies/delete", { id })) { S.stickies = S.stickies.filter((s) => s.id !== id); renderStickies(); }
    } else saveText(body);
  });
  board.addEventListener("click", (e) => {
    if (!e.target.classList.contains("x")) return;
    const note = e.target.closest(".note");
    confirmClick(e.target, async () => { if (await save("stickies/delete", { id: note.dataset.id })) { S.stickies = S.stickies.filter((s) => s.id !== note.dataset.id); renderStickies(); } });
  });

  // ---------- motion: water glints, and motes by day or fireflies by night ----------
  const fx = $("fx"), ctx = fx.getContext("2d");
  let motes = [];
  function seed() {
    fx.width = W; fx.height = H;
    motes = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: H * (0.45 + Math.random() * 0.55), v: 4 + Math.random() * 10, p: Math.random() * 6.3, r: 0.8 + Math.random() * 1.8 }));
  }
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000), t = now / 1000; last = now;
    ctx.clearRect(0, 0, W, H);
    const night = dominant === "night";
    // glints travel slowly along the river
    ctx.lineCap = "round";
    for (let i = 0; i < Math.min(70, waterPts.length); i++) {
      const p = waterPts[(i * 977 + Math.floor(t * 0.6 + i)) % waterPts.length];
      const a = Math.max(0, Math.sin(t * 1.7 + i * 1.3)) * (night ? 0.35 : 0.5);
      if (a < 0.05) continue;
      const len = 3 + (p[1] / H) * 9;
      ctx.strokeStyle = night ? `rgba(200,220,255,${a})` : `rgba(255,255,255,${a})`;
      ctx.lineWidth = 1 + (p[1] / H);
      ctx.beginPath(); ctx.moveTo(p[0] - len / 2, p[1]); ctx.lineTo(p[0] + len / 2, p[1]); ctx.stroke();
    }
    for (const m of motes) {
      m.y -= m.v * dt * 0.4; m.x += Math.sin(t * 0.5 + m.p) * 6 * dt + 3 * dt;
      if (m.y < H * 0.4 || m.x > W) { m.y = H * (0.75 + Math.random() * 0.25); m.x = Math.random() * W; }
      const a = night ? Math.max(0, Math.sin(t * 1.3 + m.p)) : 0.35 + 0.25 * Math.sin(t + m.p);
      if (night) {
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 6);
        g.addColorStop(0, `rgba(220,255,140,${a * 0.9})`); g.addColorStop(1, "rgba(220,255,140,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 6, 0, 6.3); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,250,225,${a})`; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.3); ctx.fill();
      }
    }
    if (!STILL) setTimeout(() => requestAnimationFrame(frame), 42); // ~24 fps
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !STILL) { last = performance.now(); requestAnimationFrame(frame); } });

  // ---------- start ----------
  function layout() {
    W = innerWidth; H = innerHeight;
    document.body.classList.toggle("portrait", H > W);
    seed(); dominant = ""; paintTime();
  }
  addEventListener("resize", layout);
  words(); layout(); refresh();
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("fading")));
  requestAnimationFrame(frame);
  if (!STILL) {
    setInterval(paintTime, 60 * 1000);
    setInterval(refresh, 30 * 1000);
    setInterval(() => S && renderGist(), 60 * 1000);
    setInterval(() => { const s = document.createElement("script"); s.src = "data.js?t=" + Date.now(); s.onload = () => { s.remove(); words(); guard(); }; document.body.appendChild(s); }, 5 * 60 * 1000);
  } else {
    Promise.all(Object.values(imgs).map((i) => i.decode().catch(() => {}))).then(() => { paintTime(); buildSamples(); document.title = "ready"; });
  }
})();
