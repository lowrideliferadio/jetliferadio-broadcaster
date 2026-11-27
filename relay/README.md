# Browser GO LIVE relay (Jet Life)

Small additive process for “GO LIVE → This browser” on `stream.jetliferadio.com`. It never touches Icecast, Liquidsoap or the main API process until someone actually presses GO LIVE.

Copy `etb-live-relay.env.example` to a **server-only** env file (`chmod 600`). Set `LIVE_TARGET` to **this station’s** live DJ input (same host/port/mount/password the Jet Life Mac-app profile uses). Do not reuse Lowride’s source password. Do not commit the filled file.

`ALLOWED_ORIGINS` should be `https://stream.jetliferadio.com`. For a first-boot test you can also allow `http://127.0.0.1:8771`.

See `docs/SETUP.md` and the comments in `live_relay.py`.
