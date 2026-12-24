# How Garden Hub works

```mermaid
flowchart LR
    P["Plash (desktop)"] -->|"http://127.0.0.1:4377"| S["hub/server.mjs"]
    S -->|"serves"| L["live/index.html + garden.js"]
    S -->|"stdio JSON-RPC, read + write"| M["whatchadoin MCP"]
    M --> R[("routine.json")]
    S -->|"read-only, steps"| R
    S --> N[("hub/stickies.json")]
    S -->|"every 20 s"| W["tools/widget-rects"]
    T["render.py (every 5 min)"] --> D[("live/data.js")]
    T --> F[("focus.json")]
    T -->|"hourly stills"| O["out/ + desktop picture + iCloud"]
```

## Parts

| Part | What it does |
|---|---|
| `live/index.html`, `live/garden.js` | The page. Crossfades the four paintings by the clock, draws river glints and motes or fireflies on a canvas (about 24 fps, paused when hidden), lays out the cards in two columns, checks contrast, and talks to the hub. |
| `hub/server.mjs` | A small Node server with no dependencies. Serves the page and the art, and exposes `/api/*` for state, to-dos, habit ticks, step ticks, sticky notes and the one thing. Every request needs the per-install key in `.hub-token`, which the server writes into the page it serves. |
| whatchadoin MCP | One long-lived child process (`--vault <vault> --no-sync`). All whatchadoin writes go through its tools (`add_quick_task`, `toggle_quick_task`, `delete_quick_task`, `toggle_habit_log`, `toggle_habit_step`), so the hub follows the planner's own rules. |
| Steps | Read from `routine.json` with whatchadoin's own `src/utils/habitSteps.ts` (the server runs with `--experimental-strip-types`), so a habit's steps match the app exactly. |
| `tools/widget-rects` | A tiny Swift tool that lists where macOS desktop widgets sit, per display, relative to Plash's window. The page uses it to keep notes and columns clear of widgets. |
| `render.py` | Writes `live/data.js` (one thing, countdowns, ayah) every 5 minutes, and once an hour renders still images of the page with headless Chrome: a desktop picture for when Plash is off, and a portrait image copied to iCloud Drive for an iPhone Shortcuts automation. |
| `setup.sh` + `launchd/` | Creates your local files from the examples, builds the widget tool and installs the two background services. |

## Contrast guard

For every card, the page samples the painting behind it at the glass blur's scale, then picks light or dark text and the lightest glass that keeps every text colour at 4.5:1 or more (WCAG AA). It reruns when the painting changes. The result is written to `document.body.dataset.audit` for checking.

## Data the hub keeps

- `hub/stickies.json`: sticky notes (text, position, size). Desktop only.
- `focus.json`: the one thing, its why, countdowns and the ayah list.
- `.hub-token`: the request key (mode 600).

All three are gitignored.
