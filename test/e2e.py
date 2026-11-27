import asyncio, json, os, urllib.request
from playwright.async_api import async_playwright

B = os.environ.get("JL_CR", "http://127.0.0.1:8771")
OUT = os.environ.get("JL_SHOTS", "/workspace/jetlife-shots")
os.makedirs(OUT, exist_ok=True)

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome",
            args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
        ctx = await br.new_context(viewport={"width": 1440, "height": 1000})
        await ctx.grant_permissions(["microphone"], origin=B)
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(B + "/index.html#library"); await pg.wait_for_timeout(800)
        if await pg.evaluate("document.body.classList.contains('need-login')"):
            await pg.fill("#pw", "test"); await pg.click("#loginBtn"); await pg.wait_for_timeout(800)
        # wordmark
        brand = await pg.text_content(".word")
        print("BRAND", brand)
        # --- rename: single
        await pg.click("#tracks tr[data-id='4'] td:nth-child(3)"); await pg.click("#editTags")
        await pg.wait_for_selector("#tagTitle")
        await pg.click("#tagTitle"); await pg.fill("#tagTitle", "")
        await pg.type("#tagTitle", "Westside Cruise")
        await pg.click("#tagArtist"); await pg.fill("#tagArtist", "")
        await pg.type("#tagArtist", "Curren$y")
        title_v, artist_v = await pg.input_value("#tagTitle"), await pg.input_value("#tagArtist")
        print("TAG FIELDS", title_v, "|", artist_v)
        assert title_v == "Westside Cruise" and artist_v == "Curren$y", (title_v, artist_v)
        await pg.screenshot(path=f"{OUT}/cr-01-edit-tags.png")
        await pg.click("#tagSave"); await pg.wait_for_timeout(600)
        # --- rename: bulk
        await pg.check("#tracks .tag-chk[data-id='2']"); await pg.check("#tracks .tag-chk[data-id='3']"); await pg.click("#bulkEdit")
        await pg.fill("#tagArtistAll", "Jet Life Allstars")
        rows = await pg.query_selector_all("#tagBulkList .bt"); await rows[0].fill("Colorblast (Clean)")
        await pg.screenshot(path=f"{OUT}/cr-02-bulk-rename.png"); await pg.click("#tagSave"); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f"{OUT}/cr-03-library-after-rename.png")
        patches = json.load(urllib.request.urlopen(B + "/test/patches")); print("PATCHES", patches)
        titles = {(p.get("id"), p.get("title"), p.get("artist")) for p in patches}
        assert any(p.get("id")==4 and p.get("title")=="Westside Cruise" and p.get("artist")=="Curren$y" for p in patches), patches
        assert any(p.get("id")==2 and "Colorblast" in (p.get("title") or "") for p in patches), patches
        # --- on air studio
        await pg.goto(B + "/index.html#onair"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{OUT}/cr-04-onair-idle.png", full_page=True)
        await pg.click("#oaArm"); await pg.wait_for_timeout(1500)
        await pg.click("[data-pre='alien']"); await pg.click("#oaMicOn"); await pg.wait_for_timeout(500)
        await pg.click(".oa-pad[data-i='6']"); await pg.wait_for_timeout(400)
        st = await pg.evaluate("""() => { const A = OA.A, b = new Float32Array(1024); A.anL.getFloatTimeDomainData(b); let pk = 0; for (const x of b) pk = Math.max(pk, Math.abs(x));
            return {peakDb: 20*Math.log10(pk||1e-9), duck: A.duck.gain.value, gate: A.gate.gain.value, ratio: A.pitch.parameters ? A.pitch.parameters.get('ratio').value : null, ring: A.ringWet.gain.value, mic: !!A.micStream, pads: OA.PADS.filter(p=>p.buffer).length, sr: A.ctx.sampleRate, fx: document.getElementById('oaFxName').textContent}; }""")
        print("AUDIO", st)
        await pg.screenshot(path=f"{OUT}/cr-05-onair-mic-alien-airhorn.png", full_page=True)
        # Browser GO LIVE — relay may be file-target; just press and capture state
        await pg.click("#oaGo")
        for _ in range(16):
            await pg.wait_for_timeout(400)
            state = (await pg.text_content("#oaState") or "").strip()
            if state in ("ON AIR", "CONNECTING", "LIVE"): break
        print("STATE", await pg.text_content("#oaState"), "|", await pg.text_content("#oaStateSub"))
        await pg.screenshot(path=f"{OUT}/cr-06-onair-LIVE.png", full_page=True)
        try:
            await pg.click("#oaGo")
            await pg.wait_for_timeout(800)
        except Exception:
            pass
        # --- videos page
        await pg.goto(B + "/index.html#videos"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{OUT}/cr-13-videos.png", full_page=True)
        # --- mobile
        m = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        await m.add_cookies([{"name": "etb", "value": "ok", "url": B}])
        mp = await m.new_page()
        await mp.goto(B + "/index.html#onair"); await mp.wait_for_timeout(900); await mp.screenshot(path=f"{OUT}/cr-07-phone-onair.png", full_page=True)
        await mp.goto(B + "/index.html#library"); await mp.wait_for_timeout(800); await mp.screenshot(path=f"{OUT}/cr-08-phone-library.png")
        print("PAGE ERRORS", errs)
        if errs: raise SystemExit("page errors: " + " | ".join(errs))
        await br.close()

asyncio.run(main())
