# Jet Life Radio — setup guide

This is the cutover checklist for [jetliferadio.com](https://jetliferadio.com) once the domain is purchased. Nothing here spends money or creates accounts in your name. The live Lowride Life Radio stream was not changed.

Preview of the public site (live while you wait on the domain):

https://lowrideliferadio.github.io/jetliferadio-site/

Do **not** add a `CNAME` file to the site repo until DNS for `jetliferadio.com` is actually pointed at GitHub Pages. Adding it early would redirect the preview link to a domain that does not exist yet. A ready-to-rename example is in the site repo as `CNAME.example`.

Jet Life is set up so it can later move onto its own email and accounts (`admin@jetliferadio.com`, a future GitHub org, its own registrar login). Nothing in this tree is permanently tied to the Lowride email.

---

## 1. Repos

| Repo | What it is |
|---|---|
| https://github.com/lowrideliferadio/jetliferadio-site | Public site (GitHub Pages). Car-deck player, Jet Life branding, shop links, apparel carousel. |
| https://github.com/lowrideliferadio/jetliferadio-broadcaster | Independent copy of the ET Broadcaster Mac app (station switch), Jet Life control-room frontend, example Icecast/Caddy config. |

These are **copies**, not GitHub forks, so they will not pull Lowride changes unless you ask for that.

The existing Lowride repos (`lowrideliferadio-site`, `et-broadcaster-mac`) were left alone.

---

## 2. When you buy jetliferadio.com — DNS for the website

At your registrar (or DNS host), create:

**Apex (`jetliferadio.com`) — A records** (GitHub Pages):

```
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

Optional IPv6 (AAAA):

```
2606:50c0:8000::153
2606:50c0:8001::153
2606:50c0:8002::153
2606:50c0:8003::153
```

**www — CNAME:**

```
www.jetliferadio.com  →  lowrideliferadio.github.io
```

Then, in the `jetliferadio-site` repo:

1. Rename `CNAME.example` to `CNAME` (contents already: `jetliferadio.com`).
2. GitHub → the repo → Settings → Pages → Custom domain: `jetliferadio.com`. Wait for DNS check to pass, then turn on **Enforce HTTPS**.
3. In `index.html`, `robots.txt`, `sitemap.xml` and `README.md`, replace
   `https://lowrideliferadio.github.io/jetliferadio-site`
   with `https://jetliferadio.com`.
   In `404.html` the script already uses `/` on a custom domain and `/jetliferadio-site/` on github.io, so it should just work.

GitHub usually issues the HTTPS certificate within a few minutes to an hour after DNS is correct.

---

## 3. Stream and control room — `stream.jetliferadio.com`

Lowride's live control room is the ET Broadcaster stack at `stream.lowrideliferadio.com`:

- Host: Oracle Cloud, `161.153.53.174` (from the public Icecast status page)
- Icecast 2.4.4 behind Caddy on HTTPS 443
- Public mounts: `/stream` (MP3 128k), `/stream.aac` (AAC 96k), HLS
- AutoDJ (Liquidsoap), safety loop + station ID, live DJ input at port `8000` mount `/live`
- API: now playing, schedule, requests, listener map, health, kill, uploads, studio link
- Web control room on the same host (Library, Live Control, Schedule, Playblocks, Listeners, Health, Stream Fix, Settings)

That server software is **single-station** and its source is **not** in this GitHub account. Putting a `/jetlife` mount on the same Icecast, or pointing the Jet Life site at the Lowride API, would show Lowride's now-playing, schedule and catalog — and risk the station that is already on the air.

**Recommended plan (needs your OK before anyone touches a server):**

1. Stand up a **second ET Broadcaster stack** (Icecast + Liquidsoap/AutoDJ + API + control room + Caddy). Prefer a second process/container on the existing Oracle VM if it has headroom (the current box is almost idle). A second small VM is cleaner isolation but may add cost — approve that first.
2. Point `stream.jetliferadio.com` at **that** stack only (A record to the new or same IP, plus HTTPS). Example Caddy and Icecast files are in `jetliferadio-broadcaster/config/`.
3. Optional: `studio.jetliferadio.com` for the owner studio preview (Lowride's `studio.lowrideliferadio.com` currently has no public DNS).
4. In `jetliferadio-site/js/config.js`, set `prelaunch: false` once the Jet Life stream is actually on the air. The site is already pointed at `https://stream.jetliferadio.com/stream` (and `.aac`).
5. Issue a **new** Mac-app API token and DJ password for Jet Life (do not reuse Lowride's). Store them in the Mac app under the Jet Life station profile. Use `admin@jetliferadio.com` (or whatever email you later attach) on this stack, not the Lowride mailbox.

**DNS when the domain is yours and the second stack is up:**

```
stream.jetliferadio.com   A     <Jet Life stream server IP>
studio.jetliferadio.com   A     <same or studio IP>
```

Caddy will request the Let's Encrypt certificate once those names resolve.

### What needs your OK before we go further on the stream

- Copying or deploying the ET Broadcaster **server** source (it is not in GitHub; we will need a copy or SSH to a *new* stack, never a write to the live Lowride process).
- A second process on the existing Oracle VM, **or** a new VM (may add cost).
- Public-performance licensing in the US: usually SoundExchange plus BMI/ASCAP, or a streaming host that includes it — even with Curren$y's blessing for the catalog.
- Rebuilding the Mac app DMG from `jetliferadio-broadcaster` (Actions, unsigned, same as today) and installing it so the station switch is in the app you actually use. Merging that station-switch into `et-broadcaster-mac` later is optional.

---

## 4. Going live from the Mac app

ET Broadcaster 0.3.0 in `jetliferadio-broadcaster` adds a **station menu**:

- **Lowride Life Radio** → `stream.lowrideliferadio.com` (your existing Keychain login still works)
- **Jet Life Radio** → `stream.jetliferadio.com` (its own token and DJ password)

End GO LIVE before switching stations. The kill switch, AutoDJ hand-back, and phone remote talk to whichever station is selected.

Build a new unsigned `.dmg` from Actions when you are ready to install this build. Do not GO LIVE to Lowride when you mean Jet Life.

---

## 5. Track library / rename editor

The Jet Life control room (`jetliferadio-broadcaster/control-room/`) keeps the same Library page as Lowride (search, upload, queue) and **wires Edit tags**, which is only a label on Lowride today.

- Search is the existing Library search box (title, artist, album).
- Select a row (or check several) → **Edit tags** or **Bulk rename**.
- Saved names are what Icecast, On Air Now, and the public site should show.
- API the server must implement: `PATCH /api/library/:id` and `PUT /api/library/bulk`. Details in `control-room/API-LIBRARY.md`. If a renamed track is the one currently on the air, the server must push new metadata immediately.

The live Lowride control room was not modified.

---

## 6. Loading the Jet Life catalog (checklist)

Do this only on the **Jet Life** stack, never in Lowride's library.

1. Confirm licensing coverage (section 3) before putting the catalog on a public stream.
2. Sign in to the Jet Life control room → Library → Upload (same resumable `/api/uploads` flow). MP3, M4A, AAC, WAV, FLAC, OGG are accepted.
3. After upload, use **Edit tags** so title and artist are clean (not the raw file name). That is what listeners will see.
4. Build **Playblocks** for the rotation (for example Overnight Flight, Morning Departure, Cabin Pressure, Andretti Afternoon, Pilot Talk, After Hours, Weekend Jet Life). Add a safety loop and a station ID in the air chain, same as Lowride.
5. Fill the **Schedule** with those blocks.
6. Drop in station IDs / sweepers / legal IDs as their own media type so separation rules can exempt them.
7. Tune **Separation rules** (artist / title / album no-repeat).
8. Test GO LIVE from the Mac app on the Jet Life profile, then the kill switch, then hand-back to AutoDJ, without touching Lowride.
9. Flip `prelaunch` to `false` on the public site when you are happy with the sound.

The public site already has placeholder show names in prelaunch so the page is not empty. Replace them with the real schedule once the API is up (the control room Settings / site payload overrides them).

---

## 7. Shop and apparel carousel

The public site uses the clean URL only: [https://jetlifeapparel.com](https://jetlifeapparel.com) (no Google ad / UTM parameters).

- Header button, a button under the car deck, a nav jump to the carousel, and a footer link — all open in a new tab.
- The bottom carousel loads the latest products from the shop's public Shopify `products.json` (newest `published_at` first), with image, name and price, each linking to its product page in a new tab. If that feed is down, it falls back to `assets/shop/latest.json`.

- A GitHub Action in the site repo (`Refresh apparel carousel`) can refresh that fallback file about every six hours.

## 7b. Jet Life Recordings videos

The public site embeds the official [Jet Life Recordings](https://www.youtube.com/@jetliferecordings) channel (`UCpwOvOFobbf-qg-gMhrdymQ`) with a youtube-nocookie player and a thumbnail strip of the latest uploads.

- `tools/refresh-videos.py` reads the public RSS feed (`https://www.youtube.com/feeds/videos.xml?channel_id=UCpwOvOFobbf-qg-gMhrdymQ`) and writes `assets/video/latest.json`. No API key.
- A GitHub Action (`Refresh YouTube videos`) runs about every six hours, offset from the apparel refresh, and only commits when the list changes.
- If that JSON cannot load, the player falls back to the channel uploads playlist (`UUpwOvOFobbf-qg-gMhrdymQ`).
- Starting a video pauses the radio stream, and starting the radio pauses the video.


---



## 6b. Control room upgrades (ready, waiting on the stream server)

The Jet Life control room in this repo now matches the Lowride control-room upgrades, restyled in black / white / gold, and pointed only at `stream.jetliferadio.com`:

- Library **Edit tags** and **Bulk rename** (title / artist).
- **Schedule editor** — add, edit, delete and reorder shows (name, host, days, times, description, playblock, colour, overlap warning). The public site reads `GET /api/schedule` when prelaunch is off, and `assets/schedule/latest.json` until then.
- **On Air Studio** — GO LIVE from the Mac app (Jet Life profile / Keychain) or from this browser (needs the relay in `relay/`), Voice FX voice changer (including Alien) with a pitch slider, PTT, mic and music faders, auto-duck, meters, Sound FX pads (3 pages × 12, 24 built-in drops plus your own), and a music bed.
- **Videos** — upload MP4 / MOV / WebM for the in-dash player on jetliferadio.com (`POST /api/videos` …, public `GET /api/public/videos`). The preview site keeps using the Jet Life Recordings YouTube channel until that API exists.

None of this is on the air yet: it still needs the second stream stack, DNS for `stream.jetliferadio.com`, **new** Jet Life API tokens and a DJ password (do not reuse Lowride's), and the relay env (`LIVE_TARGET` on a Jet Life mount). The public site stays in prelaunch until you flip it.

To try it on this computer without touching the live station:

```bash
python3 test/mock_station.py    # http://127.0.0.1:8771
```

## 8. Cutover order (short)

1. Buy `jetliferadio.com`.
2. Point website DNS (section 2), add the `CNAME`, enable HTTPS.
3. Approve and stand up the second stream stack; point `stream.jetliferadio.com`; load the catalog; test GO LIVE.
4. Install the 0.3.0 Mac app and save the Jet Life profile.
5. Set `prelaunch: false` on the site.
6. Whenever you are ready, move admin mail and future logins to a Jet Life email.
