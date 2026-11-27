#!/usr/bin/env python3
"""ET Broadcaster — browser GO LIVE relay.

The control room page (stream.jetliferadio.com) mixes mic + voice changer + drops + music
in the browser and sends compressed audio chunks (MediaRecorder: webm/opus or Safari mp4/aac)
over a WebSocket. This relay checks the owner's session, then pipes the chunks into ffmpeg,
which connects to the station's live DJ input as a normal Icecast source — exactly what the
Mac app does with HTTP PUT. Liquidsoap then switches the air from AutoDJ to live, and back to
AutoDJ when the socket closes.

It is a separate small process: it never touches Icecast, Liquidsoap or the main API process.

Config (environment only — never commit values):
  RELAY_HOST / RELAY_PORT   where to listen (default 127.0.0.1:8099; Caddy proxies /ws/live-source here)
  API_BASE                  main API, used to check the session cookie (default http://127.0.0.1:8080)
  AUTH_PATH                 session check endpoint (default /api/auth/me; must 200 for a signed-in owner)
  LIVE_TARGET               where ffmpeg sends the source, e.g. icecast://source:PASSWORD@127.0.0.1:8000/live
                            (same host/port/mount/password the Mac app's SERVER settings use).
                            A plain file path also works, for testing.
  LIVE_FORMAT               mp3 (default) or aac
  LIVE_BITRATE              default 192k
  ALLOWED_ORIGINS           comma list; default https://stream.jetliferadio.com
"""
import asyncio, json, os, shutil, time, logging
from aiohttp import web, ClientSession, ClientTimeout

log = logging.getLogger("live-relay")
CFG = {
    "host": os.environ.get("RELAY_HOST", "127.0.0.1"),
    "port": int(os.environ.get("RELAY_PORT", "8099")),
    "api": os.environ.get("API_BASE", "http://127.0.0.1:8080").rstrip("/"),
    "auth_path": os.environ.get("AUTH_PATH", "/api/auth/me"),
    "target": os.environ.get("LIVE_TARGET", ""),
    "fmt": os.environ.get("LIVE_FORMAT", "mp3"),
    "br": os.environ.get("LIVE_BITRATE", "192k"),
    "origins": [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "https://stream.jetliferadio.com").split(",") if o.strip()],
    "ffmpeg": os.environ.get("FFMPEG", shutil.which("ffmpeg") or "ffmpeg"),
}
LOCK = asyncio.Lock()          # one browser source at a time
STATE = {"live": False, "since": 0, "bytes": 0, "who": None}


def redact(s: str) -> str:
    """Never echo the source password back to the browser or logs."""
    t = CFG["target"]
    if "@" in t and "://" in t:
        cred = t.split("://", 1)[1].split("@", 1)[0]
        s = s.replace(cred, "***")
    return s


async def check_owner(req: web.Request) -> bool:
    cookie = req.headers.get("Cookie", "")
    if not cookie:
        return False
    try:
        async with ClientSession(timeout=ClientTimeout(total=6)) as s:
            async with s.get(CFG["api"] + CFG["auth_path"], headers={"Cookie": cookie, "X-ETB": "1"}) as r:
                if r.status != 200:
                    return False
                try:
                    j = await r.json(content_type=None)
                except Exception:
                    return True
                role = (j or {}).get("role") or ((j or {}).get("user") or {}).get("role")
                return role in (None, "owner", "admin", "dj")
    except Exception as e:
        log.warning("auth check failed: %s", e)
        return False


def ffmpeg_cmd(mime: str):
    tgt = CFG["target"]
    codec = ["-c:a", "libmp3lame", "-b:a", CFG["br"], "-ar", "44100", "-ac", "2"]
    fmt = ["-f", "mp3"]; ctype = "audio/mpeg"
    if CFG["fmt"] == "aac":
        codec = ["-c:a", "aac", "-b:a", CFG["br"], "-ar", "44100", "-ac", "2"]; fmt = ["-f", "adts"]; ctype = "audio/aac"
    inp = ["-f", "webm"] if "webm" in mime else (["-f", "mp4"] if "mp4" in mime else [])
    out = []
    if tgt.startswith("icecast://"):
        out = ["-content_type", ctype, "-ice_name", "Jet Life Radio · LIVE", "-ice_public", "0", tgt]
    else:
        out = ["-y", tgt]
    return [CFG["ffmpeg"], "-hide_banner", "-loglevel", "error", "-fflags", "+genpts+nobuffer",
            *inp, "-i", "pipe:0", "-af", "aresample=async=1", *codec, *fmt, *out]


async def ws_live(req: web.Request):
    origin = req.headers.get("Origin", "")
    if CFG["origins"] != ["*"] and origin not in CFG["origins"]:
        return web.Response(status=403, text="origin")
    if not await check_owner(req):
        return web.Response(status=401, text="sign in first")
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=4 << 20)
    await ws.prepare(req)
    if not CFG["target"]:
        await ws.send_json({"type": "error", "detail": "LIVE_TARGET is not set on the server"}); await ws.close(); return ws
    if LOCK.locked():
        await ws.send_json({"type": "error", "detail": "Another browser is already live"}); await ws.close(); return ws
    async with LOCK:
        mime = req.query.get("mime", "audio/webm")
        proc = await asyncio.create_subprocess_exec(*ffmpeg_cmd(mime), stdin=asyncio.subprocess.PIPE,
                                                    stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
        STATE.update(live=False, since=time.time(), bytes=0)
        err_tail = []

        async def read_err():
            async for line in proc.stderr:
                err_tail.append(redact(line.decode(errors="replace").strip())); del err_tail[:-6]

        async def watch():
            # report "live" once ffmpeg has been fed and stayed up; report errors if it dies
            while proc.returncode is None:
                await asyncio.sleep(0.5)
                if not STATE["live"] and STATE["bytes"] > 0 and time.time() - STATE["since"] > 2:
                    STATE["live"] = True
                    if not ws.closed: await ws.send_json({"type": "status", "state": "live"})
            if not ws.closed:
                await ws.send_json({"type": "error", "detail": "; ".join(err_tail) or f"encoder stopped ({proc.returncode})"})
                await ws.close()

        t1 = asyncio.create_task(read_err()); t2 = asyncio.create_task(watch())
        await ws.send_json({"type": "status", "state": "connecting"})
        try:
            async for msg in ws:
                if msg.type == web.WSMsgType.BINARY:
                    if proc.returncode is not None: break
                    proc.stdin.write(msg.data); STATE["bytes"] += len(msg.data)
                    try: await asyncio.wait_for(proc.stdin.drain(), 5)
                    except asyncio.TimeoutError: pass
                elif msg.type == web.WSMsgType.TEXT and msg.data == "ping":
                    await ws.send_json({"type": "pong", "bytes": STATE["bytes"]})
        finally:
            try: proc.stdin.close()
            except Exception: pass
            try: await asyncio.wait_for(proc.wait(), 5)
            except asyncio.TimeoutError: proc.kill()
            t1.cancel(); t2.cancel()
            STATE.update(live=False)
            log.info("browser live ended after %.0fs, %d bytes", time.time() - STATE["since"], STATE["bytes"])
    return ws


async def status(req):
    return web.json_response({"live": STATE["live"], "since": STATE["since"], "bytes": STATE["bytes"], "configured": bool(CFG["target"])})


def make_app():
    app = web.Application()
    app.router.add_get("/ws/live-source", ws_live)
    app.router.add_get("/ws/live-source/status", status)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    web.run_app(make_app(), host=CFG["host"], port=CFG["port"])
