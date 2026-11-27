/* VIDEOS — MP4 clips for the video player under the car decks on jetliferadio.com.
   Uses the station's existing endpoints (same ones the /studio phone remote's F5 VIDEO tab uses):
   GET /api/videos · POST /api/videos?title=… (multipart, server converts to H.264 + poster) · PATCH /api/videos/:id · PUT /api/videos/order · DELETE /api/videos/:id
   The public site reads GET /api/public/videos (enabled + ready clips, in this order) and refreshes on the station's "videos" event. */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = (p, o) => window.ETB_API(p, o);
  const say = t => (window.toastCR ? window.toastCR(t) : alert(t));
  const fmtB = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB';
  const mmss = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
  let VIDS = [], USAGE = null, timer = 0;
  const murl = s => /^(https?:)?\//.test(s) ? s : '/media/videos/' + encodeURI(s);

  async function load() {
    const r = await api('/api/videos'); VIDS = r.videos || []; USAGE = r.usage || null; render();
    clearTimeout(timer); if (VIDS.some(v => v.status === 'processing')) timer = setTimeout(() => $('#p-videos').classList.contains('on') && load().catch(() => {}), 3000);
  }
  function render() {
    const u = USAGE; if (u) { const p = Math.min(100, u.used_bytes / u.quota_bytes * 100);
      $('#vidUsage').innerHTML = `<div class="silk" style="display:flex;justify-content:space-between"><span>VIDEO STORAGE</span><span style="color:#9ff0b6">${fmtB(u.used_bytes)} of ${fmtB(u.quota_bytes)}${u.disk_free_bytes != null ? ' · ' + fmtB(u.disk_free_bytes) + ' disk free' : ''}</span></div>
        <div class="vid-meter"><i style="width:${p.toFixed(1)}%" class="${p > 85 ? 'hot' : ''}"></i></div>`; }
    $('#vidCount').textContent = `${VIDS.length} CLIP${VIDS.length === 1 ? '' : 'S'} · ${VIDS.filter(v => v.enabled && v.status === 'ready').length} ON THE PLAYER`;
    $('#vidList').innerHTML = VIDS.map((v, i) => `<li class="vid-row ${v.enabled ? '' : 'off'}" data-id="${v.id}" draggable="true">
        <span class="grip" title="Drag to reorder">⋮⋮</span><span class="num digits">${i + 1}</span>
        <div class="vid-thumb" style="${v.poster ? `background-image:url(${murl(v.poster)})` : ''}">${v.status === 'ready' && v.src ? '<button class="vid-play" data-a="play" title="Preview">▶</button>' : ''}</div>
        <div class="vid-meta"><input class="input vid-title" value="${esc(v.title)}" maxlength="120" aria-label="Title"><span class="sub2">${v.status === 'ready' ? `${mmss(v.duration)} · ${v.width}×${v.height} · ${fmtB(v.size || 0)}` : v.status === 'failed' ? '<b style="color:#ff6b60">Conversion failed</b> ' + esc(v.error || '') : '<span class="glow-a">Converting to H.264…</span>'}</span></div>
        <label class="vid-sw" title="Show on the public player"><input type="checkbox" data-a="en" ${v.enabled ? 'checked' : ''}><i></i><span class="silk">${v.enabled ? 'ON PLAYER' : 'HIDDEN'}</span></label>
        <span class="vid-acts"><button class="cap" data-a="up" ${i ? '' : 'disabled'}>▲</button><button class="cap" data-a="down" ${i < VIDS.length - 1 ? '' : 'disabled'}>▼</button><button class="cap red" data-a="del">🗑</button></span></li>`).join('')
      || '<li class="sub2" style="padding:16px">No clips yet. Upload an MP4 above and it shows up in the player under the car decks.</li>';
  }

  /* ---------- upload (one request per file, with progress) ---------- */
  const queue = []; let busy = false;
  function addFiles(files) {
    const ok = [...files].filter(f => /^video\/(mp4|webm|quicktime)$/.test(f.type) || /\.(mp4|m4v|mov|webm)$/i.test(f.name));
    if (ok.length < files.length) say('Only MP4 / MOV / WebM videos can be uploaded');
    ok.forEach(f => { const row = document.createElement('li'); row.className = 'vid-up';
      row.innerHTML = `<div class="vid-up-h"><input class="input" value="${esc(f.name.replace(/\.[^.]+$/, ''))}" maxlength="120" aria-label="Title for ${esc(f.name)}"><span class="sub2">${fmtB(f.size)}</span><button class="cap" data-x>✕</button></div>
        <div class="vid-meter"><i></i></div><div class="sub2 st">Waiting…</div>`;
      $('#vidUploads').prepend(row); const job = {f, row, cancel: false}; queue.push(job);
      row.querySelector('input').onchange = e => { const t = e.target.value.trim(); if (job.vid != null && t) api('/api/videos/' + job.vid, {method:'PATCH', body:JSON.stringify({title:t})}).then(() => { say('Title saved'); load(); }).catch(x => say('Not saved: ' + x.message)); };
      row.querySelector('[data-x]').onclick = () => { job.cancel = true; job.xhr && job.xhr.abort(); row.remove(); }; });
    pump();
  }
  async function pump() { if (busy) return; busy = true; while (queue.length) { const j = queue.shift(); if (!j.cancel) await upload(j); } busy = false; load().catch(() => {}); }
  function upload(j) { return new Promise(res => {
    const bar = j.row.querySelector('.vid-meter i'), st = j.row.querySelector('.st'), title = () => j.row.querySelector('input').value.trim() || j.f.name.replace(/\.[^.]+$/, '');
    const fd = new FormData(); fd.append('file', j.f, j.f.name);
    const x = new XMLHttpRequest(); j.xhr = x; const t0 = Date.now();
    const sent = title(); x.open('POST', '/api/videos?title=' + encodeURIComponent(sent)); x.setRequestHeader('X-ETB', '1'); x.withCredentials = true;
    x.upload.onprogress = e => { if (!e.lengthComputable) return; const p = e.loaded / e.total; bar.style.width = (p * 100).toFixed(1) + '%';
      const sp = e.loaded / Math.max(1, (Date.now() - t0) / 1000); st.textContent = `Uploading ${fmtB(e.loaded)} / ${fmtB(e.total)} · ${fmtB(sp)}/s · ${Math.max(0, Math.round((e.total - e.loaded) / Math.max(sp, 1)))} s left`; };
    x.onload = () => { if (x.status === 401) { document.body.classList.add('need-login'); st.textContent = 'Signed out — sign in and upload again'; }
      else if (x.status < 300) { try { const v = JSON.parse(x.responseText); if (v && v.id != null) j.vid = v.id; if (v && v.id != null && title() !== sent) api('/api/videos/' + v.id, {method:'PATCH', body:JSON.stringify({title:title()})}).then(() => load()).catch(() => {}); } catch (e) {}
        j.row.classList.add('ok'); bar.style.width = '100%'; st.textContent = '✓ Uploaded — converting to H.264 + poster. It appears on the player when ready.'; setTimeout(() => { if (document.activeElement !== j.row.querySelector('input')) j.row.remove(); }, 8000); }
      else { j.row.classList.add('bad'); st.textContent = x.status === 413 ? '✕ Too big for the server’s upload limit — trim it or export at 720p' : '✕ ' + (x.status + ' ' + (x.responseText || '').slice(0, 160)); }
      res(); };
    x.onerror = () => { j.row.classList.add('bad'); st.textContent = '✕ Network dropped — try again on Wi-Fi'; res(); }; x.onabort = () => res();
    x.send(fd); }); }
  const drop = $('#vidDrop'), input = $('#vidFiles');
  $('#vidPick').onclick = () => input.click(); input.onchange = () => { addFiles(input.files); input.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };

  /* ---------- edit / reorder / delete ---------- */
  const saveOrder = async ids => { await api('/api/videos/order', {method:'PUT', body:JSON.stringify({order:ids})}); await load(); say('Order saved — the player follows it'); };
  $('#vidList').addEventListener('change', async e => { const li = e.target.closest('li[data-id]'); if (!li) return; const id = +li.dataset.id;
    try { if (e.target.matches('[data-a=en]')) { await api('/api/videos/' + id, {method:'PATCH', body:JSON.stringify({enabled:e.target.checked})}); say(e.target.checked ? 'Showing on the player' : 'Hidden from the player'); load(); }
      else if (e.target.matches('.vid-title')) { const t = e.target.value.trim(); if (!t) return load(); await api('/api/videos/' + id, {method:'PATCH', body:JSON.stringify({title:t})}); say('Title saved'); load(); } }
    catch (x) { say('Not saved: ' + x.message); load(); } });
  $('#vidList').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.vid-title')) e.target.blur(); });
  $('#vidList').addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === 'en') return; const li = b.closest('li[data-id]'); const id = +li.dataset.id, ids = VIDS.map(v => v.id), i = ids.indexOf(id);
    try { if (b.dataset.a === 'del') { const v = VIDS[i]; if (!confirm(`Delete “${v.title}” and its files? It disappears from the player.`)) return; await api('/api/videos/' + id, {method:'DELETE'}); say('Clip deleted'); return load(); }
      if (b.dataset.a === 'play') { const v = VIDS[i]; const m = $('#vidPrev'); m.hidden = false; m.innerHTML = `<div class="plate box vid-prev-in"><h3>${esc(v.title)}<span style="flex:1"></span><button class="cap" data-c>✕ Close</button></h3><video src="${murl(v.src)}" ${v.poster ? `poster="${murl(v.poster)}"` : ''} controls autoplay playsinline></video></div>`;
        m.onclick = ev => { if (ev.target === m || ev.target.closest('[data-c]')) { m.hidden = true; m.innerHTML = ''; } }; return; }
      const j = b.dataset.a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; await saveOrder(ids); }
    catch (x) { say('Not saved: ' + x.message); } });
  // drag to reorder (mouse / trackpad)
  let dragId = null;
  $('#vidList').addEventListener('dragstart', e => { const li = e.target.closest('li[data-id]'); if (!li || e.target.matches('input')) return; dragId = +li.dataset.id; li.classList.add('dragging'); });
  $('#vidList').addEventListener('dragover', e => { if (dragId == null) return; e.preventDefault(); const li = e.target.closest('li[data-id]'); $$('#vidList li').forEach(x => x.classList.toggle('drop-at', x === li)); });
  $('#vidList').addEventListener('drop', async e => { e.preventDefault(); const li = e.target.closest('li[data-id]'); $$('#vidList li').forEach(x => x.classList.remove('drop-at', 'dragging'));
    if (!li || dragId == null) return; const to = +li.dataset.id; const ids = VIDS.map(v => v.id).filter(x => x !== dragId); ids.splice(ids.indexOf(to), 0, dragId); dragId = null; try { await saveOrder(ids); } catch (x) { say('Not saved: ' + x.message); } });
  $('#vidList').addEventListener('dragend', () => { dragId = null; $$('#vidList li').forEach(x => x.classList.remove('drop-at', 'dragging')); });

  const obs = new MutationObserver(() => { if ($('#p-videos')?.classList.contains('on')) load().catch(() => {}); });
  obs.observe($('#p-videos'), {attributes:true, attributeFilter:['class']});
  window.VIDS_PAGE = {load};
})();
