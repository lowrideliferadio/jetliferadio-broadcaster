# ET Broadcaster Studio — Mac app (.dmg)

## Get the .dmg (no Mac build tools needed)
1. Push this project to a GitHub repo (private is fine).
2. GitHub → Actions → **macOS DMG** → *Run workflow* (tick *universal* if you also want Intel Macs).
3. When it finishes (~10–15 min), download the **ET-Broadcaster-dmg** artifact → `ET-Broadcaster-0.3.0-arm64.dmg`.

Or build on the M1 yourself: `xcode-select --install`, `brew install cmake create-dmg`, then `cd mac-app && ./build-dmg.sh`.

## Install
Open the .dmg and drag **ET Broadcaster** onto **Applications** (the E.T.TATTOO window shows where).

### First launch (unsigned app — Gatekeeper)
The app is not signed with a paid Apple Developer ID ($99/yr), so macOS blocks a normal double-click the first time:
1. In Applications, **right-click (or Control-click) ET Broadcaster → Open**.
2. Click **Open** in the warning. macOS remembers this; after that it opens normally.
3. On macOS 15+, if there is no Open button: try to open it once, then go to **System Settings → Privacy & Security**, scroll down to
   "ET Broadcaster was blocked…" and click **Open Anyway**.
(Terminal alternative: `xattr -dr com.apple.quarantine "/Applications/ET Broadcaster.app"`.)

## Connect it to a station (Lowride or Jet Life)
The header has a **station menu**. Pick **Lowride Life Radio** or **Jet Life Radio**. Each station has its own Keychain
entries (server URL, API token, GO LIVE host / mount / DJ password), so one does not overwrite the other. Existing
Lowride logins keep working after this update. End GO LIVE before switching stations.

Click **SERVER** to review or paste the logins. Defaults:

| | Lowride Life Radio | Jet Life Radio |
|---|---|---|
| Remote link | `https://stream.lowrideliferadio.com` | `https://stream.jetliferadio.com` |
| GO LIVE host | `stream.lowrideliferadio.com` | `stream.jetliferadio.com` |
| Port / mount / user | `8000` / `/live` / `source` | `8000` / `/live` / `source` |

The token and DJ password are stored in the **macOS Keychain** (never in a file). When the remote link is up, the
header shows **REMOTE LINK: CONNECTED · (station name)** and the phone remote can play/stop/kill the decks.
The link is plain HTTPS long-polling (`/api/studio/link`).

Jet Life's control room is not on the air until the second station stack is deployed (see `docs/SETUP.md`). Do not GO
LIVE to Lowride when you mean to be on Jet Life.

## GO LIVE (broadcast your mix)
1. Choose the station in the header, then click **SERVER**. Type that station's **DJ password** in *GO LIVE password*.
   Click **TEST GO LIVE LOGIN** (checks the password without going on air), then **SAVE**.
2. Press **GO LIVE**. The button turns red and counts `ON AIR m:ss`. Within ~2 s the station switches from the AutoDJ to
   your decks (listeners hear it ~5-10 s later because of their player buffer).
3. Press the button again to end. The AutoDJ comes back by itself within ~1 s. If the app quits, crashes or the Wi-Fi
   drops, the server does the same automatically (the app keeps retrying every 3 s while GO LIVE is on).
* If your decks are silent for 15 s while you're live, the AutoDJ fills in and you're back on air as soon as sound returns.
* Encoder: Ogg Vorbis ~160 kbps from the app; the server re-encodes the public stream (MP3 128k / AAC 96k).
* Backup: any Icecast source encoder works with the same 5 settings, e.g. **BUTT** (free, butt.sourceforge.net):
  Server type Icecast, address `stream.jetliferadio.com` (or `stream.lowrideliferadio.com`), port `8000`, mount `live`, user `source`, that station's DJ password.

## What's in this build (honest)
| Works | Not yet |
|---|---|
| Two decks: load a file, play/stop with motor start/brake, pitch ±8 %, grab-and-scratch on perfectly round platters (sinc resampler engine) | Mic channel (GO LIVE sends the deck mix only) |
| Crossfader (click-free gain smoothing) | MIDI jog mapping UI (engine supports MIDI jog decoding) |
| GO LIVE: Icecast source client to the selected station's `:8000/live`, auto-reconnect, phone remote GO LIVE / END LIVE | |
| KILL: tap = safe (cut live + mic), hold 2 s = OFF AIR, RESTORE — runs on the server | Library sync / upload from the Mac (use the studio web page's Library → upload for now; same resumable API) |
| Remote link: phone remote can play/stop/kill decks; status shows on the phone | Spin-down animation on KILL |

## Can it be built from Linux (osxcross)? — No, not reliably
osxcross needs the macOS SDK extracted from Xcode (Apple's licence only allows using it on Apple hardware), JUCE's
CMake build then needs `juceaide`, Objective-C++ frameworks and `actool`/`ibtool`-style resource steps that osxcross
does not provide, and the result still has to be ad-hoc signed for Apple Silicon (`codesign` is macOS-only; `rcodesign`
can do it but is another moving part). The GitHub macOS runner is free, legal and produces a real build, so that is the
supported path. What *is* verified on Linux: the same sources compile and link as a Linux app against JUCE 9.0.5
(the only Mac-specific file, `Source/platform/SecretStore_mac.mm`, is swapped for the portable one).

## Cross-platform rule
Everything outside `app/Source/platform/` must stay portable C++ (engine has no JUCE at all). Windows comes later:
add `SecretStore_win.cpp` (Credential Manager) and an Inno Setup/MSIX installer — see `../PRODUCT-LATER.md`.
