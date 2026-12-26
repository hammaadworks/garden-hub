// Garden hub: serves the living wallpaper to Plash at http://127.0.0.1:4377 and turns clicks into
// whatchadoin actions. Every whatchadoin read and write goes through its MCP server (its own logic,
// never hand-edited JSON). Sticky notes live only on the desktop, in hub/stickies.json.
// Localhost only; each request needs this run's token.
import { createServer } from "node:http";
import { spawn, execFile } from "node:child_process";
import { readFile, writeFile, rename } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { extname, join, normalize } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

// settings live in config.json (copied from config.example.json by setup.sh); "~" means your home folder
const ROOT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const CONFIG = JSON.parse(await readFile(join(ROOT, "config.json"), "utf8").catch(() => readFile(join(ROOT, "config.example.json"), "utf8")));
const home = (p) => String(p).replace(/^~(?=\/|$)/, homedir());
const PORT = CONFIG.port || 4377;
const WHATCHADOIN = home(CONFIG.whatchadoin);
const VAULT = home(CONFIG.vault);
const NOTES = join(ROOT, "hub/stickies.json");
const ROUTINE = join(WHATCHADOIN, "data/routine.json"); // read-only here (steps); every write goes through the MCP
// whatchadoin is optional: its own pure step logic (needs --experimental-strip-types) and its MCP are used when present
let steps_ = null;
try { steps_ = await import(join(WHATCHADOIN, "src/utils/habitSteps.ts")); } catch { console.log("whatchadoin not found: habits and to-dos are off"); }
const HAS_W = !!steps_;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// step text for the screen: links become their words; whatchadoin counter links (+34 @Counter/Item) are hidden
const plain = (t) => String(t).replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (_, a, __, b) => b || a).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[+-]?\d*\s*@[^\s@]+(\s*[-–]\s*)?/g, " ").replace(/[*_`]/g, "").replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
// the token survives restarts (a page Plash already has open keeps working); kept outside the web root
const TOKEN_FILE = join(ROOT, ".hub-token"); // gitignored, mode 600
let TOKEN = "";
try { TOKEN = (await readFile(TOKEN_FILE, "utf8")).trim(); } catch {}
if (!/^[a-f0-9]{32}$/.test(TOKEN)) { TOKEN = randomBytes(16).toString("hex"); await writeFile(TOKEN_FILE, TOKEN, { mode: 0o600 }); }
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png", ".mp4": "video/mp4", ".json": "application/json" };

// ---------- one long-lived MCP child, JSON-RPC over stdio ----------
let mcp = null, nextId = 1, waiting = new Map(), buf = "";
function startMcp() {
  mcp = spawn(process.execPath, ["--experimental-strip-types", "mcp-server/index.ts", "--vault", VAULT, "--no-sync"],
    { cwd: WHATCHADOIN, stdio: ["pipe", "pipe", "ignore"] });
  mcp.on("error", () => {}); // a missing or broken MCP must never crash the hub; requests just fail
  mcp.stdin.on("error", () => {});
  buf = "";
  mcp.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { const m = JSON.parse(line); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } } catch {}
    }
  });
  mcp.on("exit", () => { for (const w of waiting.values()) w({ error: { message: "mcp exited" } }); waiting.clear(); mcp = null; });
  rpc("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "garden-hub", version: "1" } }).catch(() => {});
}
function rpc(method, params) {
  if (!mcp) startMcp();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { waiting.delete(id); reject(new Error("mcp timeout")); }, 20000);
    waiting.set(id, (m) => { clearTimeout(t); m.error ? reject(new Error(m.error.message)) : resolve(m.result); });
    mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}
async function tool(name, args = {}) {
  const r = await rpc("tools/call", { name, arguments: args });
  const text = r?.content?.[0]?.text ?? "{}";
  try { return JSON.parse(text); } catch { return { message: text }; }
}

// ---------- where macOS desktop widgets sit (per display), refreshed every 20 s ----------
// Ignore transient empty readings (Space switch, full-screen app, Mission Control) and tiny 1-4 px jitter
// so cards and sticky notes never jump on screen.
let zones = [];
const zoneCache = new Map();
const sameRects = (a, b) => a.length === b.length && a.every((r, i) =>
  Math.abs(r.x - b[i].x) <= 4 && Math.abs(r.y - b[i].y) <= 4 &&
  Math.abs(r.w - b[i].w) <= 4 && Math.abs(r.h - b[i].h) <= 4);
function readZones() {
  execFile(join(ROOT, "tools/widget-rects"), { timeout: 5000 }, (err, out) => {
    if (err) return;
    try {
      const screens = JSON.parse(out).screens || [];
      if (!screens.length) return; // Plash momentarily off-screen: keep last stable layout
      let changed = false;
      for (const sc of screens) {
        const k = `${sc.w}x${sc.h}`, prev = zoneCache.get(k);
        const rects = (sc.rects || []).slice().sort((a, b) => a.x - b.x || a.y - b.y);
        if (!prev || !sameRects(prev.rects, rects)) {
          zoneCache.set(k, { w: sc.w, h: sc.h, rects });
          changed = true;
        }
      }
      if (changed) zones = [...zoneCache.values()];
    } catch {}
  });
}
readZones(); setInterval(readZones, 20000);

// ---------- views of whatchadoin for the page ----------
async function state() {
  if (!HAS_W) return { score: {}, blocks: [], gist: [], tasks: [], stickies: await loadNotes(), zones, whatchadoin: false };
  const [gist, tasks] = await Promise.all([tool("read_daily_gist"), tool("read_quick_tasks")]);
  const timed = (gist.habits || []).filter((h) => h.startTime != null).sort((a, b) => a.startTime - b.startTime);
  // steps of every habit today, from the routine file with whatchadoin's own helpers
  let steps = {}, routineName = "", routineStart = "";
  try {
    const st = JSON.parse(await readFile(ROUTINE, "utf8")), r = st.routines.find((x) => x.id === st.activeRoutineId), date = today();
    routineName = r?.name || ""; routineStart = r?.start || "";
    for (const h of r?.habits || []) {
      const labels = steps_.stepLabels(h); if (!labels.length) continue;
      const done = new Set(steps_.stepsDone(r, date, h));
      steps[h.id] = labels.map((l) => ({ label: l, text: plain(l), done: done.has(l) }));
    }
  } catch {}
  return {
    score: gist.habitScore || {},
    blocks: timed.map((h) => ({ id: h.id, name: h.name, start: h.startTime, end: h.endTime, done: h.done, steps: steps[h.id] || [] })),
    gist: (gist.habits || []).map((h) => ({ id: h.id, name: h.name, start: h.startTime, end: h.endTime, done: h.done, weekly: h.weekly, steps: (steps[h.id] || []).length, stepsDone: (steps[h.id] || []).filter((x) => x.done).length })),
    tasks: [...(tasks.pending || []), ...(tasks.completed || [])].map((t) => ({ id: t.id, name: t.name, done: !!t.completed })),
    stickies: await loadNotes(),
    zones,
    routineName,
    routineStart,
    whatchadoin: true,
  };
}

// ---------- http ----------
const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const body = (req) => new Promise((ok) => { let s = ""; req.on("data", (d) => (s += d)); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { ok({}); } }); });
async function loadNotes() { try { return JSON.parse(await readFile(NOTES, "utf8")); } catch { return []; } }
async function saveNotes(notes) { const tmp = `${NOTES}.${randomBytes(4).toString("hex")}.tmp`; await writeFile(tmp, JSON.stringify(notes, null, 1)); await rename(tmp, NOTES); }
let noteQueue = Promise.resolve(); // read-modify-write of stickies.json, one at a time
const withNotes = (fn) => (noteQueue = noteQueue.then(fn, fn));
const num = (v, d) => (Number.isFinite(+v) ? Math.round(+v) : d);
const clean = (b, old = {}) => ({ id: old.id || randomBytes(6).toString("hex"), text: String(b.text ?? old.text ?? "").slice(0, 4000),
  x: num(b.x, old.x ?? 64), y: num(b.y, old.y ?? 560), w: num(b.w, old.w ?? 192), h: num(b.h, old.h ?? 176), at: Date.now() });

createServer(async (req, res) => {
  try {
    // only our own origin: a page whose domain re-resolves to 127.0.0.1 (DNS rebinding) gets nothing, not even the key
    if (![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host)) return send(res, 421, "wrong host", "text/plain");
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname.startsWith("/api/")) {
      if (req.headers["x-hub-token"] !== TOKEN) return send(res, 403, { error: "token" });
      const p = url.pathname, m = req.method, b = m === "GET" ? {} : await body(req);
      if (m !== "GET") console.log(new Date().toISOString(), m, p);
      if (p === "/api/state" && m === "GET") return send(res, 200, await state());
      if (p === "/api/tasks" && m === "POST" && b.name?.trim()) return send(res, 200, await tool("add_quick_task", { name: b.name.trim() }));
      if (p === "/api/tasks/toggle" && m === "POST" && b.id) return send(res, 200, await tool("toggle_quick_task", { taskId: b.id }));
      if (p === "/api/tasks/delete" && m === "POST" && b.id) return send(res, 200, await tool("delete_quick_task", { taskId: b.id }));
      if (p === "/api/focus" && m === "POST" && (b.focus || b.why)) {
        // today's one thing lives in focus.json (render.py reads it); data.js is patched too so a reload shows it at once
        const fpath = join(ROOT, "focus.json");
        const f = JSON.parse(await readFile(fpath, "utf8").catch(() => readFile(join(ROOT, "focus.example.json"), "utf8")));
        for (const k of ["focus", "why"]) if (typeof b[k] === "string" && b[k].trim()) f[k] = b[k].trim().slice(0, 120);
        const tmp = `${fpath}.${randomBytes(4).toString("hex")}.tmp`;
        await writeFile(tmp, JSON.stringify(f, null, 2)); await rename(tmp, fpath);
        try { // data.js may not exist yet on a fresh install; render.py writes it within 5 minutes anyway
          const dpath = join(ROOT, "live/data.js"), raw = await readFile(dpath, "utf8"), wall = JSON.parse(raw.replace(/^window\.WALL = /, "").replace(/;\s*$/, ""));
          wall.focus = f.focus; wall.why = f.why;
          await writeFile(dpath, "window.WALL = " + JSON.stringify(wall) + ";\n");
        } catch {}
        return send(res, 200, { focus: f.focus, why: f.why });
      }
      if (p === "/api/habit/toggle" && m === "POST" && b.id) return send(res, 200, await tool("toggle_habit_log", { habitId: b.id }));
      if (p === "/api/habit/step" && m === "POST" && b.id && b.step) return send(res, 200, await tool("toggle_habit_step", { habitId: b.id, step: b.step }));
      if (p === "/api/stickies" && m === "POST")
        return send(res, 200, await withNotes(async () => { const n = await loadNotes(), note = clean(b); n.push(note); await saveNotes(n); return note; }));
      if (p === "/api/stickies/edit" && m === "POST" && b.id) {
        const out = await withNotes(async () => { const n = await loadNotes(), i = n.findIndex((x) => x.id === b.id); if (i < 0) return null; n[i] = clean(b, n[i]); await saveNotes(n); return n[i]; });
        return out ? send(res, 200, out) : send(res, 404, { error: "note" }); }
      if (p === "/api/stickies/delete" && m === "POST" && b.id)
        return send(res, 200, await withNotes(async () => { const n = await loadNotes(); await saveNotes(n.filter((x) => x.id !== b.id)); return { ok: true }; }));
      return send(res, 404, { error: "unknown" });
    }
    // static: the live page and its art
    let path = url.pathname === "/" ? "/live/index.html" : url.pathname;
    path = normalize(path).replace(/^(\.\.[/\\])+/, "");
    if (!path.startsWith("/live/") && !path.startsWith("/art/")) return send(res, 404, "not found", "text/plain");
    let data = await readFile(join(ROOT, path));
    if (path.endsWith("index.html"))
      data = data.toString().replace("</head>", `<meta name="hub-token" content="${TOKEN}"><base href="/live/"></head>`);
    send(res, 200, data, TYPES[extname(path)] || "application/octet-stream");
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`garden hub on http://127.0.0.1:${PORT}`));
