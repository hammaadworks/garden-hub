#!/usr/bin/env python3
"""Garden Hub: words for the page and still images of it.

The scene lives in live/ (painted art from art/, crossfaded by the clock, river glints and fireflies).
hub/server.mjs serves it to Plash at http://127.0.0.1:4377 with live whatchadoin to-dos and sticky notes. This script:
  1. writes live/data.js (today's focus, countdowns, ayah) for the page,
  2. renders still PNGs of the page at the current hour (Mac 2560x1600, iPhone 1290x2796),
  3. sets the Mac desktop to the still (fallback when Plash is off) and copies the iPhone
     still to iCloud Drive for a Shortcuts automation.
launchd runs it every 5 minutes (live data) and re-renders the stills once an hour.

Run: python3 render.py [--no-set] [--force]
"""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
_cfg_path = os.path.join(HERE, "config.json") if os.path.exists(os.path.join(HERE, "config.json")) else os.path.join(HERE, "config.example.json")
CONFIG = json.load(open(_cfg_path))
LIVE = os.path.join(HERE, "live")
OUT = os.path.join(HERE, "out")
CACHE = os.path.join(HERE, "cache")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ICLOUD = os.path.expanduser(CONFIG.get("icloudStillFolder", "~/Library/Mobile Documents/com~apple~CloudDocs/Garden Hub"))
MAX_AYAH_CHARS = 150  # longer ayat crowd the layout; the picker moves on to the next one
# name: (css width, css height, device scale)
SIZES = {"mac": (1280, 800, 2), "iphone": (645, 1398, 2)}  # iPhone: 1290x2796


def ayah(ref: str) -> dict:
    """Arabic (Uthmani) + Saheeh International, cached forever per ref."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, ref.replace(":", "_") + ".json")
    if os.path.exists(path):
        return json.load(open(path))
    url = f"https://api.alquran.cloud/v1/ayah/{ref}/editions/quran-uthmani,en.sahih"
    with urllib.request.urlopen(url, timeout=15) as r:
        data = json.load(r)["data"]
    item = {"ar": data[0]["text"], "en": data[1]["text"],
            "ref": f"{data[0]['surah']['englishName']} {ref}"}
    json.dump(item, open(path, "w"), ensure_ascii=False)
    return item


def pick_ayah(refs: list, today: dt.date) -> dict:
    start = today.timetuple().tm_yday
    fallback = None
    for i in range(len(refs)):  # skips refs that fail offline or are too long
        try:
            a = ayah(refs[(start + i) % len(refs)])
        except Exception:
            continue
        if len(a["ar"]) <= MAX_AYAH_CHARS:
            return a
        fallback = fallback or a
    return fallback or {"ar": "", "en": "", "ref": ""}


def countdowns(items: list, today: dt.date) -> list:
    rows = []
    for c in items:
        days = (dt.date.fromisoformat(c["date"]) - today).days
        if days < 0:
            continue
        when = "Today" if days == 0 else ("1 day" if days == 1 else f"{days} days")
        rows.append({"label": c["label"], "when": when, "days": days})
    return sorted(rows, key=lambda r: r["days"])


def write_live_data(cfg: dict, a: dict, today: dt.date) -> None:
    data = {"focus": cfg["focus"], "why": cfg.get("why", ""),
            "countdowns": [{"label": r["label"], "when": r["when"]} for r in countdowns(cfg["countdowns"], today)],
            "ayah": a, "stamp": dt.datetime.now().isoformat(timespec="minutes")}
    with open(os.path.join(LIVE, "data.js"), "w") as f:
        f.write("window.WALL = " + json.dumps(data, ensure_ascii=False) + ";\n")


def shoot(size: tuple, hour: float, png: str) -> None:
    """Still of the live page (painting + words; the hub needs the server, so it stays off).
    Headless Chrome sometimes captures before the painting shows, so that is checked and retried."""
    w, h, scale = size
    url = f"file://{LIVE}/index.html?still=1&hour={hour:.2f}"
    for _ in range(4):
        tmp = tempfile.mkdtemp(prefix="garden-hub-")
        try:
            subprocess.run([
                CHROME, "--headless=new", f"--user-data-dir={tmp}/profile", "--hide-scrollbars",
                "--allow-file-access-from-files", "--virtual-time-budget=8000",
                f"--force-device-scale-factor={scale}", f"--window-size={w},{h}", f"--screenshot={png}", url,
            ], check=True, capture_output=True, timeout=90)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        detail = subprocess.run([shutil.which("magick") or "/opt/homebrew/bin/magick", png, "-gravity", "south",
                                 "-crop", "40%x20%+0+0", "-format", "%[fx:standard_deviation]", "info:"],
                                capture_output=True, text=True).stdout.strip()
        if detail and float(detail) > 0.04:  # the painted meadow is full of detail; the bare page is flat navy
            return


def set_mac(png: str) -> None:
    subprocess.run(["osascript", "-e",
        f'tell application "System Events" to tell every desktop to set picture to POSIX file "{png}"'],
        check=True, capture_output=True, timeout=30)


def main() -> None:
    now = dt.datetime.now()
    today, hour = now.date(), now.hour + now.minute / 60
    fpath = os.path.join(HERE, "focus.json")
    cfg = json.load(open(fpath if os.path.exists(fpath) else os.path.join(HERE, "focus.example.json")))
    write_live_data(cfg, pick_ayah(cfg["ayat"], today), today)
    os.makedirs(OUT, exist_ok=True)
    hour_mark = now.strftime("%Y%m%d-%H")
    if "--force" not in sys.argv and any(f.startswith("mac-" + hour_mark) for f in os.listdir(OUT)):
        return  # this hour's still exists; only the live data needed refreshing
    stamp = now.strftime("%Y%m%d-%H%M")
    for name, size in SIZES.items():
        # macOS caches by path, so each render gets a new file name; older ones are removed.
        for old in os.listdir(OUT):
            if old.startswith(name + "-") and old != f"{name}-{stamp}.png":
                os.remove(os.path.join(OUT, old))
        shoot(size, hour, os.path.join(OUT, f"{name}-{stamp}.png"))
    if "--no-set" in sys.argv:
        return
    set_mac(os.path.join(OUT, f"mac-{stamp}.png"))
    if os.path.isdir(os.path.dirname(ICLOUD)):
        os.makedirs(ICLOUD, exist_ok=True)
        shutil.copyfile(os.path.join(OUT, f"iphone-{stamp}.png"), os.path.join(ICLOUD, "iphone.png"))


if __name__ == "__main__":
    main()
