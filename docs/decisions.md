# Decisions

Each decision with its why. Newest last.

- **D1 · Plash shows a local web page as the desktop.** macOS cannot animate a wallpaper or host clickable widgets on its own, and Plash is free and light (about 40 MB). A page also works the same on any Mac.
- **D2 · Painted art, not code-drawn scenes.** My taste is hand-painted, daylit, layered nature with flowing water. Code-drawn scenes looked flat next to it, so the four paintings were generated on free Hugging Face Spaces from my taste notes, and code only adds gentle motion.
- **D3 · whatchadoin is written only through its MCP.** The planner has its own rules (steps tick habits, private items, data safety); going through its tools keeps them. Steps are read with its own helper for the same reason.
- **D4 · Sticky notes live only on the desktop.** I want them as a scratch surface, not as vault notes; I copy one into Obsidian by hand when it matters.
- **D5 · Two flex columns, and notes keep clear of cards and widgets.** No overlap, nothing hidden. Shifts made to keep a note clear are display-only, so a different screen size never rearranges my board.
- **D6 · Contrast is checked, not assumed.** The page picks text colour and glass strength per painting so every text passes WCAG AA.
- **D7 · One per-install key.** The hub only listens on 127.0.0.1, but any website I visit could still call it; the key stops that. It survives restarts so an open page keeps working, and a refused page reloads itself (at most once a minute). The hub also refuses any request whose Host is not 127.0.0.1 or localhost, so a DNS-rebinding page cannot read the key.
- **D8 · Use what is available first.** Prayer times come from my PrayWatch widget, not from new code; the garden makes room for it.
- **D9 · whatchadoin is optional.** Without it the hub still serves the garden, the one thing, the ayah and sticky notes, and hides the habit and to-do cards.
