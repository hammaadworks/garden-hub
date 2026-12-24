# Garden Hub

A living desktop for macOS: a hand-painted garden where rivers flow, that follows the clock from dawn to night, with my day on top of it. My one thing, the ayah of the day, my to-dos, my current habit with its steps, my Daily Gist and my sticky notes, all clickable, right on the wallpaper.

I built it because I wanted my desktop to feel like a calm place and still keep me on track. It is free and open source, so take what inspires you.

## What it does

- **Painted garden, alive:** four paintings (dawn, day, dusk, night) crossfade by the time of day; the scene breathes slowly, light glints along the river, pollen drifts by day and fireflies glow at night.
- **Today's one thing:** click it on the wallpaper to change it. The line under it says why it matters.
- **Ayah of the day:** Arabic (Uthmani) with the Saheeh International translation, rotating daily through a list I chose.
- **Now:** the habit I am in right now, its time, a progress bar and its steps as a checklist.
- **Daily Gist:** every habit of today in order, with its steps done and a tick.
- **To-do:** add, tick and delete quick tasks.
- **Sticky notes:** drag on any open spot to make one, move it by its top bar, resize it from the corner. They live only on the desktop.
- **Tidy by design:** cards sit in two columns that never overlap, notes stay clear of the cards and of macOS desktop widgets, and every text colour passes WCAG AA contrast at every hour.
- **Light:** the page, the hub server and Plash together use about 70 MB of RAM. The animation pauses when the desktop is hidden.

Habits, steps, the Daily Gist and to-dos come from [whatchadoin](https://github.com/hammaadworks/whatchadoin), my planner for Obsidian. The hub reads and writes them only through its MCP server, never by editing its data file. Without whatchadoin the garden, the one thing, the ayah and the sticky notes still work.

## Set up on a Mac

Needs: macOS, Node 22.6 or newer, Python 3, Google Chrome (for still images), ImageMagick and the Xcode Command Line Tools. Optional: whatchadoin, and [Plash](https://sindresorhus.com/plash) from the Mac App Store to show the page as the desktop.

```bash
git clone https://github.com/hammaadworks/garden-hub.git ~/codespace/garden-hub
cd ~/codespace/garden-hub
./setup.sh
```

Then:

1. Edit `config.json` if your whatchadoin folder or vault are somewhere else.
2. In Plash, add `http://127.0.0.1:4377`.
3. Turn on Plash's **Browsing Mode** (menu-bar icon, or set a shortcut in Plash's Settings) when you want to click; turn it off for a normal desktop. In Plash's Settings, "Bring browsing mode to the front" brings the garden above your windows while you edit.
4. Edit `focus.json` (or just click the one thing on the wallpaper) and the ayah list in it.

`setup.sh` is safe to run again. It creates your own `config.json`, `focus.json` and notes file from the examples, builds the small widget helper, and starts two background services (the hub, and a renderer that refreshes the words and still images).

## Privacy

Everything stays on the Mac. The hub listens only on `127.0.0.1`, and every request needs a key that only the page served by the hub knows. Your notes, your one thing, your settings and that key are in `.gitignore`. The only network calls are to fetch an ayah's text the first time it is shown (cached after that).

## How it works

See [docs/architecture.md](docs/architecture.md) and the decisions behind it in [docs/decisions.md](docs/decisions.md).

## Credits

- Paintings generated with FLUX.1 Krea [dev] and FLUX.1 Kontext [dev] on Hugging Face Spaces, from my own taste notes; see those models' licenses before reusing the images.
- Quran text and translation from the Al Quran Cloud API (Uthmani script, Saheeh International).
- Plash by Sindre Sorhus. Sticky-note interaction inspired by [Manifest](https://www.manifest.app/).

## License

MIT, see [LICENSE](LICENSE).
