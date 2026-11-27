# Jet Life Radio — broadcaster (ET Broadcaster)

Independent copy of the ET Broadcaster Mac studio app, plus a Jet Life control-room frontend and example stream configs.

This is **not** a GitHub fork of `et-broadcaster-mac`, so the two trees can diverge safely. The live Lowride stream is not changed by this repo.

## What is in here

- `mac-app/` — ET Broadcaster Studio **0.3.0**, with a **station switch** (Lowride Life Radio / Jet Life Radio). Each station keeps its own Keychain URL, API token and DJ password. Existing Lowride logins keep working. End GO LIVE before switching stations.
- `control-room/` — the web control room for `stream.jetliferadio.com` (On Air Studio, Library, Live Control, Schedule, Videos, Playblocks, Listeners, Health, Settings, Stream Fix). Includes **Edit tags / Bulk rename**, a **schedule editor**, **GO LIVE** (Mac app or this browser) with a voice changer and Sound FX pads, and **MP4 uploads** for the public video player. See `control-room/README.md` and `control-room/API-LIBRARY.md`.
- `relay/` — optional browser GO LIVE process (ffmpeg → this station’s live DJ input). Env example only; never commit `LIVE_TARGET` passwords.
- `test/` — local stand-in API (`mock_station.py`) and Playwright checks. Default port **8771** so it does not collide with other local work.
- `config/` — example Icecast and Caddy files for a **second**, standalone station. Every password is `CHANGE_ME`.

## Get a new .dmg

GitHub → Actions → **macOS DMG** → Run workflow (tick *universal* for Intel + Apple Silicon). After 10–15 minutes, download **ET-Broadcaster-dmg**. The app is still unsigned (no paid Apple Developer ID). First launch: right-click → Open.

The server software that currently runs `stream.lowrideliferadio.com` is **not** in this GitHub account. A second control room cannot go on the air until that stack is copied onto a separate process or machine. See `docs/SETUP.md`.

Do not commit tokens, `.env` files, or DJ passwords.
