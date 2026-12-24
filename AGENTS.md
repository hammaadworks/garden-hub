# Garden Hub: rules for agents

I am Hammaad; this is my living desktop (see README.md, docs/architecture.md, docs/decisions.md). Write docs in the first person as me.

- Read the graph first (`graphify-out/`), then the files.
- whatchadoin data is written ONLY through its MCP tools; `routine.json` is read-only here.
- My data never enters git: `config.json`, `focus.json`, `hub/stickies.json`, `.hub-token`, `live/data.js`, `cache/`, `out/` stay ignored. Never put my tasks, notes or habits in screenshots, docs or commits.
- UI bar: no overlap, nothing hidden or broken, WCAG AA contrast (the page audits itself), check every change in the browser at 1440x869 and in Plash.
- After changing `hub/server.mjs`, restart it: `launchctl kickstart -k gui/$(id -u)/works.hammaad.garden-hub`. Pages reload themselves if their key is refused.
- Git is mine: never commit or push; leave changes for my review. Small work goes into `tasks/` as a brief (folder = status, rules in tasks/README.md).
