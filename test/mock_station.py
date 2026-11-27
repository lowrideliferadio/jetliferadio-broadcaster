"""Local stand-in for the station API + the real live relay, for testing only (no real server touched)."""
import json, os, sys, time
from aiohttp import web
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'relay'))
import live_relay
SITE = os.path.join(os.path.dirname(__file__), '..', 'control-room')
LIB = [{"id": i, "title": t, "artist": a, "type": "music", "duration": 200 + i, "lufs": -11.0, "gain_db": -5.0, "bpm": 90, "plays": 3, "added_at": time.time()}
       for i, (t, a) in enumerate([("Kamikaze Drive", "Curren$y & Harry Fraud"), ("Colorblast", "Curren$y & Harry Fraud"), ("Jet Life Theme", "Jet Life Recordings"), ("track_04_final_MASTER", "unknown")], 1)]
PATCHES = []
D = ["mon","tue","wed","thu","fri","sat","sun"]
SHOWS = [{"id": 1, "name": "Morning Departure", "days": "mon,tue,wed,thu,fri", "start_min": 360, "end_min": 600, "playblock_id": 1, "color": "#C9A24A", "host": "AutoDJ", "description": "Wake-up rotation from the Jet Life catalog.", "playblock": "Standard Rotation"},
 {"id": 2, "name": "Cabin Pressure", "days": "mon,tue,wed,thu,fri", "start_min": 600, "end_min": 900, "playblock_id": 1, "color": "#8A8A8A", "host": "DJ E.T.", "description": "Midday cuts and album tracks.", "playblock": "Standard Rotation"},
 {"id": 3, "name": "Andretti Afternoon", "days": "mon,tue,wed,thu,fri", "start_min": 900, "end_min": 1140, "playblock_id": 2, "color": "#C9A24A", "host": "AutoDJ", "description": None, "playblock": "Afternoon Drive"}]
SHOW_CALLS = []
import asyncio, subprocess, tempfile
MEDIA = tempfile.mkdtemp(prefix="mockmedia-"); VIDEOS = []; VID_CALLS = []
async def convert(v, raw):
    out = os.path.join(MEDIA, f"v{v['id']}.mp4"); poster = os.path.join(MEDIA, f"v{v['id']}.jpg")
    p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", "-movflags", "+faststart", out); await p.wait()
    p = await asyncio.create_subprocess_exec("ffmpeg", "-y", "-loglevel", "error", "-ss", "1", "-i", out, "-frames:v", "1", "-vf", "scale=640:-2", poster); await p.wait()
    pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", out], capture_output=True, text=True); j = json.loads(pr.stdout)
    v.update(status="ready", src=f"v{v['id']}.mp4", poster=f"v{v['id']}.jpg", duration=float(j["format"]["duration"]), width=j["streams"][0]["width"], height=j["streams"][0]["height"], size=os.path.getsize(out))
def tm(s): h, m = s.split(":"); return int(h) * 60 + int(m)
def apply(sh, b):
    for k in ("name", "host", "description", "color", "playblock_id"):
        if k in b: sh[k] = b[k]
    if "days" in b: sh["days"] = ",".join(b["days"])
    if "start" in b: sh["start_min"] = tm(b["start"])
    if "end" in b: sh["end_min"] = tm(b["end"])

def authed(r): return r.cookies.get("etb") == "ok"
async def me(r): return web.json_response({"user": "owner", "role": "owner"}) if authed(r) else web.json_response({"detail": "no"}, status=401)
async def login(r):
    resp = web.json_response({"ok": True}); resp.set_cookie("etb", "ok", httponly=True); return resp
async def lib(r): return web.json_response(LIB) if authed(r) else web.json_response({}, status=401)
async def patch(r):
    if not authed(r): return web.json_response({}, status=401)
    i = int(r.match_info["id"]); b = await r.json(); PATCHES.append({"id": i, **b})
    t = next(x for x in LIB if x["id"] == i); t.update({k: v for k, v in b.items() if k in ("title", "artist")}); return web.json_response(t)
async def np(r): return web.json_response({"station": "Jet Life Radio", "mode": "normal", "live": live_relay.STATE["live"], "now": {**LIB[0], "elapsed": 10}, "listeners": 1, "peak_today": 1, "peak_all_time": 5, "streams": {}, "show": "Test"})
async def patches(r): return web.json_response(PATCHES)
async def tree(r): return web.json_response({"total": 4, "media_types": [{"type": "music", "label": "Music", "count": 4}], "recent": {"1": 0, "7": 4, "30": 4}, "playlists": [], "storage": {"used_bytes": 1.2e9, "quota_bytes": 150e9, "disk_free_bytes": 80e9}})
async def sched(r): return web.json_response({"shows": SHOWS, "current": None, "tz": "America/Chicago"})
async def pbs(r): return web.json_response([{"id": 1, "name": "Standard Rotation", "slots": []}, {"id": 2, "name": "Afternoon Drive", "slots": []}])
async def show_add(r):
    if not authed(r): return web.json_response({}, status=401)
    b = await r.json(); SHOW_CALLS.append(["POST", b]); sh = {"id": max(x["id"] for x in SHOWS) + 1}; apply(sh, b); SHOWS.append(sh); return web.json_response(sh)
async def show_patch(r):
    if not authed(r): return web.json_response({}, status=401)
    b = await r.json(); i = int(r.match_info["id"]); SHOW_CALLS.append(["PATCH", i, b]); sh = next(x for x in SHOWS if x["id"] == i); apply(sh, b); return web.json_response(sh)
async def show_del(r):
    if not authed(r): return web.json_response({}, status=401)
    i = int(r.match_info["id"]); SHOW_CALLS.append(["DELETE", i]); SHOWS[:] = [x for x in SHOWS if x["id"] != i]; return web.json_response({"ok": True})
async def showcalls(r): return web.json_response(SHOW_CALLS)
async def vids(r):
    if not authed(r): return web.json_response({}, status=401)
    used = sum(v.get("size", 0) for v in VIDEOS); return web.json_response({"videos": VIDEOS, "usage": {"used_bytes": used, "quota_bytes": 20e9, "disk_free_bytes": 40e9}})
async def vid_up(r):
    if not authed(r): return web.json_response({}, status=401)
    rd = await r.multipart(); part = await rd.next(); raw = os.path.join(MEDIA, "raw-" + os.path.basename(part.filename)); n = 0
    with open(raw, "wb") as f:
        while (ch := await part.read_chunk()): f.write(ch); n += len(ch)
    v = {"id": len(VIDEOS) and max(x["id"] for x in VIDEOS) + 1 or 1, "title": r.query.get("title", part.filename), "status": "processing", "enabled": True, "size": n}
    VIDEOS.append(v); VID_CALLS.append(["POST", v["title"], n]); asyncio.ensure_future(convert(v, raw)); return web.json_response(v)
async def vid_patch(r):
    if not authed(r): return web.json_response({}, status=401)
    i = int(r.match_info["id"]); b = await r.json(); VID_CALLS.append(["PATCH", i, b]); v = next(x for x in VIDEOS if x["id"] == i); v.update({k: b[k] for k in ("title", "enabled") if k in b}); return web.json_response(v)
async def vid_del(r):
    if not authed(r): return web.json_response({}, status=401)
    i = int(r.match_info["id"]); VID_CALLS.append(["DELETE", i]); VIDEOS[:] = [x for x in VIDEOS if x["id"] != i]; return web.json_response({"ok": True})
async def vid_order(r):
    if not authed(r): return web.json_response({}, status=401)
    b = await r.json(); VID_CALLS.append(["ORDER", b["order"]]); VIDEOS.sort(key=lambda x: b["order"].index(x["id"]) if x["id"] in b["order"] else 999); return web.json_response({"ok": True})
async def pub_vids(r):
    return web.json_response([{"id": v["id"], "title": v["title"], "src": "http://127.0.0.1:8771/media/videos/" + v["src"], "poster": "http://127.0.0.1:8771/media/videos/" + v["poster"], "duration": v["duration"]} for v in VIDEOS if v["enabled"] and v["status"] == "ready"])
async def pub_site(r): return web.json_response({"video": {"enabled": True, "loop": True, "shuffle": False}})
async def vidcalls(r): return web.json_response(VID_CALLS)
@web.middleware
async def cors(req, handler):
    resp = await handler(req)
    if req.path.startswith(("/api/public", "/media", "/api/nowplaying", "/api/schedule", "/api/history")): resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp
MAC_LIVE = {"on": False}
async def studio_cmd(r):
    if not authed(r): return web.json_response({}, status=401)
    b = await r.json(); cmd = b.get("cmd")
    if cmd == "golive.start": MAC_LIVE["on"] = True
    elif cmd == "golive.stop": MAC_LIVE["on"] = False
    return web.json_response({"ok": True, "detail": "going live" if MAC_LIVE["on"] else "live ended - AutoDJ resumes"})
async def remote_state(r):
    return web.json_response({"studio": {"connected": True, "status": {"live": {"on": MAC_LIVE["on"] or live_relay.STATE["live"], "state": "on air" if (MAC_LIVE["on"] or live_relay.STATE["live"]) else "ready"}, "decks": {}}}})
async def anyapi(r): return web.json_response([] if r.path in ("/api/queue", "/api/history", "/api/events", "/api/playblocks", "/api/audit") else {})
async def index(r): raise web.HTTPFound("/index.html")
app = live_relay.make_app(); app._client_max_size = 2 << 30; app.middlewares.append(cors)
app.router.add_post("/api/studio/cmd", studio_cmd); app.router.add_get("/api/remote/state", remote_state)
app.router.add_get("/api/auth/me", me); app.router.add_post("/api/auth/login", login); app.router.add_get("/api/library", lib); app.router.add_get("/api/library/tree", tree)
app.router.add_patch("/api/library/{id}", patch); app.router.add_get("/api/nowplaying", np); app.router.add_get("/test/patches", patches)
app.router.add_get("/api/schedule", sched); app.router.add_get("/api/playblocks", pbs); app.router.add_post("/api/shows", show_add)
app.router.add_patch("/api/shows/{id}", show_patch); app.router.add_delete("/api/shows/{id}", show_del); app.router.add_get("/test/shows", showcalls)
app.router.add_get("/api/videos", vids); app.router.add_post("/api/videos", vid_up); app.router.add_patch("/api/videos/{id}", vid_patch); app.router.add_delete("/api/videos/{id}", vid_del)
app.router.add_put("/api/videos/order", vid_order); app.router.add_get("/api/public/videos", pub_vids); app.router.add_get("/api/public/site", pub_site); app.router.add_get("/test/videos", vidcalls)
app.router.add_static("/media/videos", MEDIA)
app.router.add_route("*", "/api/{tail:.*}", anyapi); app.router.add_get("/", index); app.router.add_static("/", SITE)
web.run_app(app, host="127.0.0.1", port=int(os.environ.get("PORT", "8771")))
