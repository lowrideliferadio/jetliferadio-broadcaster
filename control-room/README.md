# Jet Life Radio — control room

Frontend for `https://stream.jetliferadio.com` (black / white / gold). It is an independent copy of the ET Broadcaster control room, not a fork of the live Lowride page, and it never calls Lowride's API or reuses Lowride tokens.

## Pages

| Feature | Where | Server needs |
|---|---|---|
| **Edit tags / Bulk rename** (title + artist) | Library | `PATCH /api/library/:id` (and optional `PUT /api/library/bulk`) — see `API-LIBRARY.md` |
| **Schedule editor** — add / edit / delete / reorder shows | Schedule | `POST /api/shows`, `PATCH` / `DELETE /api/shows/:id`. jetliferadio.com reads `GET /api/schedule` |
| **ON AIR STUDIO** — GO LIVE, Voice FX (Normal, Deep, Demon, Chipmunk, Robot, Alien, Radio, Phone, Echo, Stadium + pitch), Mic On / PTT / Lock Mic, Music + Mic faders, auto-duck, Air/Cue, L/R meters, Sound FX pads (3×12, 24 built-in drops, load your own), music bed | On Air Studio | **Mac app** uses `POST /api/studio/cmd`. **This browser** needs the relay in `../relay/` |
| **Videos** — upload MP4 / MOV / WebM, rename, hide, reorder | Videos | `POST /api/videos` etc. Public player reads `GET /api/public/videos` once the station is live |

## Local preview

```bash
# Demo fixtures only (no server):
#   open control-room/index.html?demo=1

# Stand-in API + relay (does not touch the live Lowride station):
python3 test/mock_station.py          # http://127.0.0.1:8771
# Sign in with any password; the mock sets a session cookie.
```

The live stream server for Jet Life is not up yet. Do not point this UI at `stream.lowrideliferadio.com`.
