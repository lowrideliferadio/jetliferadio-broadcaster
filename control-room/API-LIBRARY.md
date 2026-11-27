# Library tag editor — API the Jet Life control room expects

The Lowride control room already has a Library page with search, upload, queue, and an **Edit tags** button, but that button is not wired (no click handler and no rename API in the public JS). The Jet Life control room copy wires it.

Renames are stored on the station (not in the filename) and must be what AutoDJ / Icecast / the public site use for now-playing and On Air Now.

## Endpoints (owner session required)

### Rename one track
`PATCH /api/library/:id`

```json
{ "title": "Runway Lights", "artist": "Curren$y" }
```

Response: the updated track object (same shape as `GET /api/library` rows).

### Rename many tracks
`PUT /api/library/bulk`

```json
{
  "updates": [
    { "id": 12, "title": "Runway Lights", "artist": "Curren$y" },
    { "id": 15, "title": "Cabin Pressure", "artist": "Jet Life Recordings" }
  ]
}
```

## What the server must do (important)

1. Save `title` and `artist` on the library record (database or sidecar metadata). Do not only rename the file.
2. Use those fields whenever a track is now playing: Icecast metadata, `GET /api/nowplaying`, and the `/ws` `nowplaying` event.
3. If the track being renamed is the one currently on the air, push the new metadata immediately so the public site and the On Air Now header update without waiting for the next song.
4. Keep an audit row (who changed which track, old → new names).
5. Never accept these routes without the owner login. Do not put secrets in git.

Until this backend is running on `stream.jetliferadio.com`, the editor UI will show a save error. The public radio site is not affected.

# Schedule, studio and videos — APIs the control room expects

All of these require the **owner session** (same cookie as the rest of the dashboard). They talk only to `https://stream.jetliferadio.com` — never to the Lowride API, and never with Lowride tokens. Do not put secrets in git.

## Schedule editor

The public site reads `GET /api/schedule` (and falls back to `assets/schedule/latest.json` in prelaunch or if the API is down). Saved changes therefore show on jetliferadio.com once the station is live.

- `GET /api/schedule` — `{ shows, current, tz }`. Each show: `id`, `name`, `host`, `days` (comma list or array), `start_min` / `end_min` (or `start` / `end` as `HH:MM` on write), `description`, `color`, `playblock` / `playblock_id`.
- `GET /api/playblocks` — list with `id` and `name` (for the playblock picker).
- `POST /api/shows` — create. Body: `{ name, host, days, start, end, description, color, playblock_id }`.
- `PATCH /api/shows/:id` — update the same fields.
- `DELETE /api/shows/:id` — remove. The public schedule drops it immediately.

## GO LIVE

- `POST /api/studio/cmd` with `{ "cmd": "golive.start" }` or `{ "cmd": "golive.stop" }` — tells the Mac ET Broadcaster app (Jet Life profile) to go live or hand back to AutoDJ. Separate Jet Life Keychain credentials, never Lowride's.
- `GET /api/remote/state` — whether the Mac studio is connected and live.
- Browser GO LIVE is a WebSocket to `/ws/live-source` on the same host, proxied to the relay in `relay/live_relay.py`. The relay checks `GET /api/auth/me` with the browser cookie, then ffmpeg-pushes to **this station's** live DJ input (`LIVE_TARGET` in the relay env — a Jet Life mount, not Lowride's). See `relay/` and `docs/SETUP.md`.

## Videos (MP4 uploads for the in-dash player)

Ported from the Lowride control-room Videos page (landed in that working tree; same ET Broadcaster endpoints the phone remote's VIDEO tab uses):

- `GET /api/videos` — `{ videos, usage }` (owner).
- `POST /api/videos?title=…` — multipart file. Server converts to H.264 and makes a poster.
- `PATCH /api/videos/:id` — `{ title, enabled }`.
- `PUT /api/videos/order` — `{ order: [ids] }`.
- `DELETE /api/videos/:id`.
- Public: `GET /api/public/videos` — enabled + ready clips, in this order. The public site can switch the in-dash unit to these clips once the Jet Life stream server exists. Until then the preview keeps using the Jet Life Recordings YouTube channel.

Until `stream.jetliferadio.com` is stood up, these UIs work against the local stand-in (`test/mock_station.py`) or `?demo=1`. On a live empty API they will show a save/upload error and will not affect Lowride.
