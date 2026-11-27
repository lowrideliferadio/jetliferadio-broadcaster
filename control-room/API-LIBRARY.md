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
