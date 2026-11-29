# Jet Life studio remote (owner phone console)

Jet Life copy of the ET Broadcaster web studio (`/studio/` on the station), taken read-only from the live Lowride studio on 2026-11-29
and rebranded. Static files only: `index.html`, `js/remote.js`, `js/vfd.js`, `css/remote.css`, `assets/`. It talks same-origin to the
ET Broadcaster API (`/api/site`, `/api/site/asset`, `/api/remote/state`, ...), so it only works once Jet Life has its own stack at
`stream.jetliferadio.com`. Never serve it from, or point it at, the Lowride server.

Settings (F7) includes everything Lowride shipped on 2026-11-29:
- **Colours → Page background colour**: quick swatches (Light blue first, no red), any-colour picker, then SAVE & PUBLISH.
  Colour schemes are Jet Life: jet black (gold on black, default), white gold, light blue, chrome blue, custom. No red scheme.
- **Background**: Jet Life presets from the public site's `js/bg.js` (night sky default).
- **Deck Pic**: picture above the deck. Stored as a hidden social `_hero`; USE THE ORIGINAL restores `assets/brand/jlr-full.webp`.
- **Player Logo**: lock-screen MediaSession art + sticky mini player. Stored as a hidden social `_player`; USE THE ORIGINAL restores the Jet Life mark.
  Hidden `_` socials are not shown in the socials editor or on the public Follow list, so no new API field or server restart is needed.
- Live preview iframe loads the public site with `?preview=1` only (no `?demo=1`, so no invented listeners or cities).
- Fix page: Lowride's Auto Fix wording and health cells (catch-up 60 s, swap, live ice, mixed). The server-side Auto Fix behaviour is not part of this repo.

Default public site: `https://lowrideliferadio.github.io/jetliferadio-site` (override with `?site=`).
