/* ET Broadcaster Cloud dashboard — vanilla JS, talks to /api and /ws */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const P = new URLSearchParams(location.search); const DEMO = P.has('demo');
const TYPES = {music:'Music',sfx:'Sound FX',jingle:'Jingle',promo:'Promo',id:'Station ID',news:'News',commercial:'Commercial',interview:'Interview'};
const fmt = s => { s = Math.max(0, s || 0); return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`; };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let NP = null, NP_T0 = 0, MODE = 'normal', LIVE = false, SEL = null, LIBF = {type:null, recent:null, playlist:null, q:''};

async function api(path, opt = {}) {
  if (DEMO) return demo(path, opt);
  const r = await fetch(path, {credentials:'same-origin', headers:{'Content-Type':'application/json', 'X-ETB':'1'}, ...opt});
  if (r.status === 401) { document.body.classList.add('need-login'); throw new Error('auth'); }
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
const post = (p, b, m = 'POST') => api(p, {method:m, body:JSON.stringify(b || {})});
window.ETB_API = api;

/* ---------------- header / now playing ---------------- */
function setNP(d) {
  NP = d; window.NP_STATE = d; NP_T0 = performance.now() / 1000 - (d.now?.elapsed || 0);
  MODE = d.mode; LIVE = d.live;
  $('#npT').textContent = d.now?.title || '—'; $('#npA').textContent = [d.now?.artist, TYPES[d.now?.type] || d.now?.type].filter(Boolean).join('  ·  ');
  $('#npShow').textContent = (d.show || 'AutoDJ').toUpperCase();
  setListeners(d.listeners, d.peak_today, d.peak_all_time);
  $('#lvT').textContent = d.now?.title || '—'; $('#lvA').textContent = d.now?.artist || '';
  applyMode(d.mode, d.live);
}
function applyMode(mode, live) {
  MODE = mode; document.body.classList.toggle('mode-off', mode === 'off');
  const oa = $('#onair'); oa.classList.toggle('off', mode === 'off');
  $('#onairTxt').textContent = mode === 'off' ? 'OFF AIR' : 'ON AIR';
  $('#onairSrc').textContent = mode === 'off' ? 'OUTPUTS STOPPED' : mode === 'safe' ? 'KILL · AUTODJ SAFE' : live ? 'LIVE · DJ E.T.' : 'AUTODJ';
  const ks = $('#killState'); if (ks) {
    ks.textContent = {normal:'NORMAL', safe:'SAFE · LIVE CUT', off:'OFF AIR'}[mode];
    ks.className = 'digits ' + (mode === 'normal' ? 'glow-g' : mode === 'safe' ? 'glow-a' : 'glow-r');
    $('#killDesc').textContent = {normal: live ? 'DJ live on air · AutoDJ standby' : 'Live input armed · AutoDJ on air', safe:'Live input + mic gated off · AutoDJ on air, no dead air', off:'All outputs stopped · mounts down · listeners disconnected'}[mode];
  }
  const on = (id, v, cls) => { const e = $(id); if (e) { e.classList.toggle('active', v); } };
  on('#nLive', mode === 'normal' && live); on('#nAuto', mode !== 'off' && !(mode === 'normal' && live)); on('#nSafe', false);
  $('#lLive') && ($('#lLive').className = 'led ' + (live ? (mode === 'normal' ? 'on red' : 'on amber') : ''));
  $('#w1')?.classList.toggle('hot', mode === 'normal' && live); $('#w2')?.classList.toggle('hot', mode !== 'off');
  ['#w3', '#w4'].forEach(w => $(w)?.classList.toggle('hot', mode !== 'off'));
  $('#ledLive').className = 'led ' + (live ? 'on red' : '');
}
setInterval(() => {
  const tz = 'America/Chicago';
  $('#clock').textContent = new Date().toLocaleTimeString('en-GB', {timeZone:tz, hour12:false});
  if (NP && NP.now?.duration) { const rem = NP.now.duration - (performance.now()/1000 - NP_T0); $('#lvRem').textContent = '-' + fmt(rem); }
  vu();
}, 100);
function vuBar(el, v) { if (!el) return; if (!el.children.length) el.innerHTML = '<i></i>'.repeat(32);
  [...el.children].forEach((c, i) => { const f = i / 31; c.className = f <= v ? (f < .65 ? 'g' : f < .85 ? 'a' : 'r') : ''; }); }
function vu() { const on = MODE !== 'off'; const t = performance.now() / 1000;
  vuBar($('#vuL'), on ? .55 + .25 * Math.abs(Math.sin(t * 6.3)) + .08 * Math.sin(t * 17) : 0);
  vuBar($('#vuR'), on ? .52 + .25 * Math.abs(Math.sin(t * 5.7 + .6)) + .08 * Math.sin(t * 15) : 0);
  vuBar($('#navL'), on ? .6 + .22 * Math.abs(Math.sin(t * 6.1)) : 0); vuBar($('#navR'), on ? .58 + .22 * Math.abs(Math.sin(t * 5.3 + 1)) : 0); }

/* ---------------- KILL switch (guarded, tap = safe, hold 2 s = off air) ---------------- */
function guard(el) {
  let timer = null, held = false;
  el.addEventListener('click', e => { if (!el.classList.contains('open')) { el.classList.add('open'); setTimeout(() => el.classList.remove('open'), 6000); e.stopPropagation(); } });
  el.addEventListener('pointerdown', e => { if (!el.classList.contains('open')) return; held = false; el.classList.add('armed');
    timer = setTimeout(() => { held = true; el.classList.remove('armed'); kill('off'); }, 2000); });
  const up = () => { if (!timer) return; clearTimeout(timer); timer = null; el.classList.remove('armed'); if (!held && el.classList.contains('open')) kill('safe'); };
  el.addEventListener('pointerup', up); el.addEventListener('pointerleave', () => { if (timer) { clearTimeout(timer); timer = null; el.classList.remove('armed'); } });
}
async function kill(stage) {
  if (stage === 'off' && !confirm('Take the station OFF AIR? All listeners will be disconnected.')) return;
  try { const st = await post('/api/kill', {stage, reason:'dashboard'}); applyMode(st.mode, st.live_connected); loadHist(); } catch (e) { alert('Kill failed: ' + e.message); }
}
$$('.kill').forEach(guard);
$$('.box.plate').forEach(b => b.insertAdjacentHTML('afterbegin', '<i class="screw tl"></i><i class="screw tr"></i><i class="screw bl"></i><i class="screw br"></i>'));
$('#kSafe').onclick = () => kill('safe'); $('#kOff').onclick = () => kill('off'); $('#kRestore').onclick = () => kill('restore');
$('#toAuto').onclick = () => kill('safe'); $('#skip').onclick = () => post('/api/skip');
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); kill(e.altKey ? 'off' : 'safe'); } });

/* ---------------- navigation ---------------- */
function setNav(open) {
  document.body.classList.toggle('nav-open', !!open);
  const btn = $('#menuBtn'), back = $('#navBackdrop');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (btn) btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (back) back.hidden = !open;
}
$('#menuBtn') && ($('#menuBtn').onclick = () => setNav(!document.body.classList.contains('nav-open')));
$('#navBackdrop') && ($('#navBackdrop').onclick = () => setNav(false));
$('#navClose') && ($('#navClose').onclick = () => setNav(false));
$$('nav.side a').forEach(a => a.addEventListener('click', () => setNav(false)));
addEventListener('keydown', e => { if (e.key === 'Escape') setNav(false); });

function show(p) { setNav(false); $$('.page').forEach(s => s.classList.toggle('on', s.id === 'p-' + p)); $$('nav a').forEach(a => { a.classList.toggle('on', a.dataset.p === p); a.querySelector('.led').classList.toggle('on', a.dataset.p === p); });
  const fn = {library:loadLib, schedule:loadCal, live:loadGraph, health:loadHealth, listeners:loadGeo, playblocks:loadPB, rules:loadRules, events:loadEv, widgets:loadWidgets, settings:loadSettings}[p];
  Promise.resolve(fn ? fn() : undefined).catch(e => { if (String(e && e.message) !== 'auth') console.warn(e); }); }
addEventListener('hashchange', () => show(location.hash.slice(1) || 'library'));

/* ---------------- library ---------------- */
async function loadStorage(t) { t = t || await api('/api/library/tree');
  const pct = t.storage.used_bytes / t.storage.quota_bytes; const segs = 24;
  $('#sto').innerHTML = Array.from({length:segs}, (_, i) => `<i class="${i / segs < Math.max(pct, .02) ? 'on' + (i / segs > .75 ? ' w' : '') : ''}"></i>`).join('');
  $('#stoTxt').textContent = `${(t.storage.used_bytes / 1e9).toFixed(1)} / ${(t.storage.quota_bytes / 1e9).toFixed(0)} GB`; }
async function loadLib() {
  const t = await api('/api/library/tree'); loadStorage(t);
  const row = (k, v, lbl, n, led = '') => `<div class="row ${JSON.stringify(LIBF[k]) === JSON.stringify(v) ? 'on' : ''}" data-k="${k}" data-v='${JSON.stringify(v)}'><i class="led ${led}"></i>${lbl}<span class="n">${n}</span></div>`;
  $('#tree').innerHTML = `<h3><i class="led on blue"></i>MEDIA</h3>` + row('type', null, 'All media', t.total, 'on') +
    `<div class="hd">Media types</div>` + t.media_types.map(m => row('type', m.type, `<span class="tag t-${m.type}" style="padding:1px 5px">${m.label}</span>`, m.count, m.count ? 'on' : '')).join('') +
    `<div class="hd">Recently added</div>` + [[1, 'Last 24 hours'], [7, 'Last 7 days'], [30, 'Last 30 days']].map(([d, l]) => row('recent', d, l, t.recent[d], 'amber on')).join('') +
    `<div class="hd">Playlists</div>` + t.playlists.map(p => row('playlist', p.id, '♫ ' + esc(p.name), p.n, 'blue on')).join('') +
    `<div class="hd">Uploads</div><div class="row" onclick="document.getElementById('up').click()"><i class="led"></i>⬆ Upload media…</div>`;
  $$('#tree .row[data-k]').forEach(r => r.onclick = () => { const k = r.dataset.k; LIBF = {type:null, recent:null, playlist:null, q:LIBF.q}; LIBF[k] = JSON.parse(r.dataset.v); loadLib(); });
  const pct = t.storage.used_bytes / t.storage.quota_bytes; const segs = 24;
  $('#sto').innerHTML = Array.from({length:segs}, (_, i) => `<i class="${i / segs < Math.max(pct, .02) ? 'on' + (i / segs > .75 ? ' w' : '') : ''}"></i>`).join('');
  $('#stoTxt').textContent = `${(t.storage.used_bytes / 1e9).toFixed(1)} / ${(t.storage.quota_bytes / 1e9).toFixed(0)} GB`;
  const qs = new URLSearchParams(); if (LIBF.type) qs.set('type', LIBF.type); if (LIBF.recent) qs.set('recent_days', LIBF.recent); if (LIBF.playlist) qs.set('playlist_id', LIBF.playlist); if (LIBF.q) qs.set('q', LIBF.q);
  const rows = await api('/api/library?' + qs);
  $('#libCount').textContent = `${rows.length} ITEMS`;
  window._LIBROWS = rows;
  $('#tracks').innerHTML = `<tr><th><input type="checkbox" id="tagChkAll" title="Select all"></th><th></th><th>Title / Artist</th><th>Type</th><th>Length</th><th>Loudness</th><th>BPM</th><th>Plays</th><th>Added</th></tr>` +
    rows.map((r, i) => `<tr data-id="${r.id}" class="${SEL === r.id ? 'sel' : ''}"><td><input type="checkbox" class="tag-chk" data-id="${r.id}" aria-label="Select ${esc(r.title)}"></td><td><img class="art" src="${r.art || 'assets/art-' + (r.id % 2) + '.jpg'}"></td><td><div class="ttl">${esc(r.title)}</div><div class="sub2">${esc(r.artist)}</div></td>
      <td><span class="tag t-${r.type}">${TYPES[r.type]}</span></td><td class="num">${fmt(r.duration)}</td><td class="sub2">${r.lufs != null ? r.lufs.toFixed(1) + ' LUFS · ' + (r.gain_db >= 0 ? '+' : '') + r.gain_db.toFixed(1) + ' dB' : '—'}</td>
      <td class="sub2">${r.bpm ? r.bpm.toFixed(0) : '—'}</td><td class="sub2">${r.plays || 0}</td><td class="sub2">${new Date(r.added_at * 1000).toLocaleDateString()}</td></tr>`).join('');
  $$('#tracks tr[data-id]').forEach(tr => { tr.onclick = e => { if (e.target.closest('input')) return; SEL = +tr.dataset.id; $$('#tracks tr').forEach(x => x.classList.toggle('sel', x === tr)); }; tr.ondblclick = () => qadd(0); });
  const all = $('#tagChkAll'); if (all) all.onchange = () => $$('#tracks .tag-chk').forEach(c => c.checked = all.checked);
  loadQueue(); loadHist();
}
$('#q').oninput = e => { LIBF.q = e.target.value; clearTimeout(window._qt); window._qt = setTimeout(loadLib, 250); };
$$('#p-library .ph .seg .cap').forEach(b => b.onclick = () => {
  $$('#p-library .ph .seg .cap').forEach(x => x.classList.toggle('lit', x === b));
  LIBF.recent = b.dataset.v === 'all' ? null : +b.dataset.v; loadLib();
});
async function qadd(position) { if (SEL) { await post('/api/queue', {track_id:SEL, position}); loadQueue(); } }
$('#qAdd').onclick = () => qadd(0); $('#qEnd').onclick = () => qadd(null);

function selectedTrackIds() {
  const checked = $$('#tracks .tag-chk:checked').map(c => +c.dataset.id);
  if (checked.length) return checked;
  return SEL ? [SEL] : [];
}
function trackById(id) { return (window._LIBROWS || []).find(r => r.id === id); }

function closeTagModal() { const m = $('#tagModal'); if (m) m.hidden = true; }
function openTagEditor(ids, bulk) {
  ids = ids && ids.length ? ids : selectedTrackIds();
  const err = $('#tagErr'); if (err) err.textContent = '';
  if (!ids.length) { alert('Select one or more tracks first (click a row, or use the checkboxes).'); return; }
  const modal = $('#tagModal'); if (!modal) return;
  modal.hidden = false;
  const many = bulk || ids.length > 1;
  $('#tagModalTitle').textContent = many ? `Rename ${ids.length} tracks` : 'Edit tags';
  $('#tagSingle').hidden = many;
  $('#tagBulk').hidden = !many;
  modal.dataset.ids = JSON.stringify(ids);
  if (!many) {
    const r = trackById(ids[0]) || {};
    $('#tagTitle').value = r.title || '';
    $('#tagArtist').value = r.artist || '';
    setTimeout(() => $('#tagTitle').focus(), 20);
  } else {
    $('#tagArtistAll').value = '';
    $('#tagBulkList').innerHTML = ids.map(id => {
      const r = trackById(id) || {id, title:'', artist:''};
      return `<div class="tag-bulk-row" data-id="${id}"><input class="input bt" value="${esc(r.title || '')}" aria-label="Title"><input class="input ba" value="${esc(r.artist || '')}" aria-label="Artist"></div>`;
    }).join('');
  }
}
$('#editTags') && ($('#editTags').onclick = () => openTagEditor(selectedTrackIds(), false));
$('#bulkEdit') && ($('#bulkEdit').onclick = () => openTagEditor(selectedTrackIds(), true));
$('#tagCancel') && ($('#tagCancel').onclick = closeTagModal);
$('#tagModal') && ($('#tagModal').onclick = e => { if (e.target.id === 'tagModal') closeTagModal(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#tagModal') && !$('#tagModal').hidden) closeTagModal(); });

$('#tagForm') && ($('#tagForm').onsubmit = async e => {
  e.preventDefault();
  const ids = JSON.parse($('#tagModal').dataset.ids || '[]');
  const err = $('#tagErr'); if (err) err.textContent = '';
  let updates;
  if (!$('#tagBulk').hidden) {
    const artistAll = $('#tagArtistAll').value.trim();
    updates = $$('#tagBulkList .tag-bulk-row').map(row => ({id: +row.dataset.id, title: row.querySelector('.bt').value.trim(), artist: artistAll || row.querySelector('.ba').value.trim()}));
  } else updates = [{id: ids[0], title: $('#tagTitle').value.trim(), artist: $('#tagArtist').value.trim()}];
  if (updates.some(u => !u.title)) { if (err) err.textContent = 'Every track needs a title.'; return; }
  updates = updates.filter(u => { const r = trackById(u.id) || {}; return u.title !== (r.title || '') || u.artist !== (r.artist || ''); });
  if (!updates.length) { closeTagModal(); return; }
  const btn = $('#tagSave'); btn.disabled = true; let done = 0; const failed = [];
  // One PATCH /api/library/:id per track (the route ET Broadcaster already has). Optional PUT /api/library/bulk is documented for a future Jet Life server.
  for (const u of updates) {
    btn.textContent = updates.length > 1 ? `Saving ${done + 1}/${updates.length}…` : 'Saving…';
    try { await post('/api/library/' + u.id, {title: u.title, artist: u.artist}, 'PATCH'); done++; }
    catch (ex) { failed.push(`${u.title}: ${ex.message || ex}`); }
  }
  btn.disabled = false; btn.textContent = 'Save names';
  if (failed.length) { err.textContent = `Saved ${done} of ${updates.length}. Not saved — ${failed.join(' · ')}`; }
  else { closeTagModal(); toastCR(done === 1 ? 'Name saved' : `${done} names saved`); }
  loadLib();
  try { setNP(await api('/api/nowplaying')); } catch (x) {}
});
function toastCR(t) { let e = $('#crToast'); if (!e) { e = document.createElement('div'); e.id = 'crToast'; e.className = 'cr-toast'; document.body.appendChild(e); }
  e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2600); }
window.toastCR = toastCR;


function setUpStatus(msg, cls) {
  const el = $('#upStatus'); if (!el) return;
  el.hidden = !msg; el.textContent = msg || ''; el.className = 'up-status silk' + (cls ? ' ' + cls : '');
}
function fmtBytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
async function uploadOne(file, type, onProg) {
  const start = await post('/api/uploads', {name: file.name, size: file.size, type: type || 'music'});
  const chunk = 1024 * 1024;
  let offset = 0, st = start;
  while (offset < file.size && st.status === 'receiving') {
    const blob = file.slice(offset, Math.min(file.size, offset + chunk));
    const r = await fetch('/api/uploads/' + start.id, {
      method: 'PATCH', credentials: 'same-origin',
      headers: {'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream', 'X-ETB': '1'},
      body: blob
    });
    if (!r.ok) throw new Error((await r.text()).slice(0, 200) || ('upload failed ' + r.status));
    st = await r.json(); offset = st.offset; if (onProg) onProg(offset, file.size, st.status);
  }
  const t0 = Date.now();
  while (st.status === 'processing' || st.status === 'receiving') {
    if (Date.now() - t0 > 180000) throw new Error('processing timed out');
    await new Promise(res => setTimeout(res, 400));
    st = await api('/api/uploads/' + start.id);
    if (onProg) onProg(file.size, file.size, st.status);
  }
  if (st.status === 'rejected') throw new Error(st.reason || 'rejected');
  if (st.status !== 'done') throw new Error(st.reason || ('upload ' + (st.status || 'failed')));
  return st;
}
$('#up').onchange = async e => {
  const files = [...(e.target.files || [])]; e.target.value = '';
  if (!files.length) return;
  const type = LIBF.type || 'music';
  const ok = [], bad = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      await uploadOne(f, type, (off, total, status) => {
        const pct = total ? Math.min(100, Math.round(off / total * 100)) : 0;
        const phase = status === 'processing' ? 'Processing' : 'Uploading';
        setUpStatus(`${phase} ${i + 1}/${files.length}: ${f.name} · ${pct}% (${fmtBytes(off)} / ${fmtBytes(total)})`);
      });
      ok.push(f.name);
    } catch (err) { bad.push(f.name + ' — ' + (err.message || err)); }
  }
  if (bad.length && !ok.length) setUpStatus('Upload failed: ' + bad.join(' · '), 'err');
  else if (bad.length) setUpStatus(`Uploaded ${ok.length}, failed ${bad.length}: ${bad.join(' · ')}`, 'err');
  else setUpStatus(`Uploaded ${ok.length} file${ok.length === 1 ? '' : 's'}: ${ok.join(', ')}`, 'ok');
  try { await loadLib(); } catch (err) {}
};

async function loadQueue() {
  const q = await api('/api/queue'); const tot = q.reduce((a, r) => a + (r.duration || 0), 0);
  $('#qInfo').textContent = `${q.length} ITEMS · ${fmt(tot)}`;
  $('#queue').innerHTML = q.map((r, i) => `<div class="qrow ${i ? '' : 'next'}" draggable="true" data-id="${r.id}"><span class="h">⋮⋮</span><img class="art" src="assets/art-${r.track_id % 2}.jpg" style="width:28px;height:28px">
    <div style="flex:1;min-width:0"><div class="ttl" style="overflow:hidden;text-overflow:ellipsis">${esc(r.title)}</div><div class="sub2">${esc(r.artist)} ${r.source === 'request' ? '· <span class="tag t-promo">REQUEST</span>' : ''}</div></div>
    <span class="tag t-${r.type}">${TYPES[r.type]}</span><span class="num">${fmt(r.duration)}</span></div>`).join('') || '<div class="sub2" style="padding:8px">Queue empty — AutoDJ rotation decides.</div>';
  let drag = null;
  $$('#queue .qrow').forEach(el => {
    el.ondragstart = () => { drag = el; el.classList.add('drag'); };
    el.ondragend = async () => { el.classList.remove('drag'); await api('/api/queue/order', {method:'PUT', body:JSON.stringify({order:$$('#queue .qrow').map(x => +x.dataset.id)})}); loadQueue(); };
    el.ondragover = e => { e.preventDefault(); if (drag && drag !== el) { const r = el.getBoundingClientRect(); el.parentNode.insertBefore(drag, e.clientY < r.top + r.height / 2 ? el : el.nextSibling); } };
  });
}
async function loadHist() {
  const h = await api('/api/history?kind=all&limit=40');
  $('#hist').innerHTML = h.map(r => `<div style="display:flex;gap:8px;padding:5px 2px;border-bottom:1px solid rgba(255,255,255,.04);align-items:center">
    <span class="num" style="color:var(--accent2);width:56px">${new Date(r.ts * 1000).toLocaleTimeString('en-GB', {timeZone:'America/Chicago', hour12:false})}</span>
    ${r.kind === 'kill' ? '<span class="tag t-live">KILL</span>' : r.kind === 'live' ? '<span class="tag t-commercial">LIVE</span>' : ''}
    <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.kind === 'track' ? `${r.artist} – ${r.title}` : r.title)}</span>
    <span class="sub2">${r.duration ? fmt(r.duration) : ''}</span><span class="num" title="listeners">${r.listeners ?? ''}</span></div>`).join('');
}

/* ---------------- schedule (Day / 4 Days / Week / Month) ---------------- */
let CALN = 7;
$$('#calView .cap').forEach(b => b.onclick = () => { $$('#calView .cap').forEach(x => x.classList.toggle('lit', x === b)); CALN = +b.dataset.v; loadCal(); });
async function loadCal() {
  const s = await api('/api/schedule'); const D = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const now = new Date(new Date().toLocaleString('en-US', {timeZone:'America/Chicago'}));
  const today = (now.getDay() + 6) % 7; const cal = $('#cal');
  if (CALN === 30) { // month grid
    const first = new Date(now.getFullYear(), now.getMonth(), 1); const off = (first.getDay() + 6) % 7; const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    cal.style.gridTemplateColumns = 'repeat(7,1fr)';
    cal.innerHTML = D.map(d => `<div class="dh">${d.toUpperCase()}</div>`).join('') + Array.from({length:off + days}, (_, i) => { const dd = i - off + 1; if (dd < 1) return '<div></div>';
      const wd = D[(off + dd - 1) % 7]; const sh = s.shows.filter(x => x.days.split(',').includes(wd));
      return `<div style="min-height:86px;padding:6px;border:1px solid rgba(0,0,0,.7);${dd === now.getDate() ? 'box-shadow:inset 0 0 0 2px var(--accent)' : ''}"><div class="silk">${dd}</div>${sh.slice(0, 4).map(x => `<div style="font-size:10.5px;margin-top:2px;padding:1px 4px;border-radius:3px;background:${x.color}55;border-left:3px solid ${x.color}">${esc(x.name)}</div>`).join('')}</div>`; }).join('');
    return;
  }
  const cols = Array.from({length:CALN}, (_, i) => (today + i) % 7);
  cal.style.gridTemplateColumns = `56px repeat(${CALN},1fr)`;
  const H = 44, dates = cols.map((d, i) => { const x = new Date(now); x.setDate(now.getDate() + i); return x; });
  cal.innerHTML = `<div class="dh"></div>` + cols.map((d, i) => `<div class="dh ${i === 0 ? 'today' : ''}">${D[d].toUpperCase()} ${dates[i].getDate()}</div>`).join('') +
    `<div class="body" style="grid-template-columns:56px repeat(${CALN},1fr)"><div>${Array.from({length:24}, (_, h) => `<div class="hr">${String(h).padStart(2, '0')}:00</div>`).join('')}</div>` +
    cols.map((d, i) => `<div class="col" style="height:${24 * H}px">${s.shows.filter(x => x.days.split(',').includes(D[d])).map(x => {
      const live = i === 0 && s.current && s.current.id === x.id;
      return `<div class="show ${live ? 'live' : ''}" data-sid="${x.id}" title="Tap to edit" style="--sc:${x.color};top:${x.start_min / 60 * H + 2}px;height:${(x.end_min - x.start_min) / 60 * H - 4}px"><b>${esc(x.name)}</b><small>${hhmm(x.start_min)}–${hhmm(x.end_min)} · ${esc(x.host || '')}</small><br><small style="opacity:.75">▸ ${esc(x.playblock || '')}</small></div>`; }).join('')}
      ${i === 0 ? `<div class="nowline" style="top:${(now.getHours() + now.getMinutes() / 60) * H}px"></div>` : ''}</div>`).join('') + `</div>`;
  const body = cal.querySelector('.body'); body.scrollTop = Math.max(0, (now.getHours() - 3) * H);
}

/* ---------------- graphs ---------------- */
function drawGraph(cv, samples) {
  const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; cv.width = w * r; cv.height = h * r; const c = cv.getContext('2d'); c.scale(r, r);
  c.strokeStyle = 'rgba(92,219,255,.08)'; c.lineWidth = 1; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, h * i / 6); c.lineTo(w, h * i / 6); c.stroke(); }
  for (let i = 1; i < 24; i++) { c.beginPath(); c.moveTo(w * i / 24, 0); c.lineTo(w * i / 24, h); c.stroke(); }
  if (!samples.length) return; const mx = Math.max(10, ...samples.map(s => s.listeners)) * 1.15; const t0 = samples[0].ts, t1 = samples[samples.length - 1].ts || t0 + 1;
  const pts = samples.map(s => [(s.ts - t0) / (t1 - t0 || 1) * w, h - s.listeners / mx * (h - 10)]);
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(92,219,255,.45)'); g.addColorStop(1, 'rgba(47,107,255,0)');
  c.beginPath(); c.moveTo(pts[0][0], h); pts.forEach(p => c.lineTo(...p)); c.lineTo(w, h); c.fillStyle = g; c.fill();
  c.shadowColor = '#5CDBFF'; c.shadowBlur = 12; c.strokeStyle = '#9ff0ff'; c.lineWidth = 2; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke();
  let pk = 0; samples.forEach((s, i) => { if (s.listeners > samples[pk].listeners) pk = i; }); c.shadowBlur = 14; c.shadowColor = '#FFB028'; c.fillStyle = '#ffd88a';
  c.beginPath(); c.arc(pts[pk][0], pts[pk][1], 4, 0, 7); c.fill(); c.font = '700 12px Rajdhani'; c.fillText(`PEAK ${samples[pk].listeners}`, Math.min(pts[pk][0] + 8, w - 70), pts[pk][1] - 6);
}
async function loadGraph() { await document.fonts.ready; const d = await api('/api/listeners?hours=24'); drawGraph($('#g1'), d.samples); $('#gInfo').textContent = `NOW ${d.current} · PEAK ${d.peak_today}`; }
async function loadHealth() { await document.fonts.ready;
  const h = await api('/api/health'); const l = await api('/api/listeners?hours=24'); drawGraph($('#g2'), l.samples);
  const led = v => `<span><i class="led ${v ? 'on' : 'on red'}"></i> ${v ? 'OK' : 'DOWN'}</span>`;
  $('#hStream').innerHTML = `<span>Icecast</span>${led(h.icecast)}<span>Air chain</span>${led(h.liquidsoap)}<span>Mode</span><span>${h.mode.toUpperCase()}</span><span>DJ input</span><span>${h.live_connected ? 'CONNECTED' : 'idle'}</span>` +
    Object.entries(h.mounts || {}).map(([m, v]) => `<span>/${m}</span><span>${v.listeners} listeners · ${v.bitrate || ''} kbps</span>`).join('');
  $('#hSrv').innerHTML = `<span>Load</span><span>${h.load.map(x => x.toFixed(2)).join(' / ')}</span><span>Listeners</span><span>${h.listeners} (peak ${h.peak_today})</span><span>Server time</span><span>${new Date(h.time * 1000).toLocaleString('en-US', {timeZone:'America/Chicago'})}</span>`;
  const a = await api('/api/audit'); $('#hAudit').innerHTML = a.map(r => `<div class="sub2">${new Date(r.ts * 1000).toLocaleString()} · ${esc(r.actor)} · ${esc(r.action)} ${esc(r.detail)}</div>`).join('');
}
async function loadPB() { const p = await api('/api/playblocks'); $('#pbs').innerHTML = p.map(b => `<div class="box plate"><h3><i class="led on blue"></i>${esc(b.name)}</h3>${b.slots.map((s, i) => `<div class="qrow"><span class="num">${i + 1}</span><span class="tag t-${s.type}">${TYPES[s.type]}</span></div>`).join('')}</div>`).join(''); }
async function loadRules() { const r = await api('/api/rules');
  $('#rules').innerHTML = `<span>Artist no-repeat</span><span><input class="input" id="rA" type="number" value="${r.artist_min}" style="width:90px"> min</span><span>Title no-repeat</span><span><input class="input" id="rT" type="number" value="${r.title_min}" style="width:90px"> min</span><span>Album no-repeat</span><span><input class="input" id="rB" type="number" value="${r.album_min}" style="width:90px"> min</span><span>Exempt types</span><span>${r.type_exempt.map(t => `<span class="tag t-${t}">${TYPES[t]}</span>`).join(' ')}</span>`;
  $('#saveRules').onclick = () => api('/api/rules', {method:'PUT', body:JSON.stringify({artist_min:+$('#rA').value, title_min:+$('#rT').value, album_min:+$('#rB').value})}); }
async function loadEv() { const e = await api('/api/events'); $('#evs').innerHTML = `<tr><th>Name</th><th>When</th><th>Inserts</th><th>Enabled</th></tr>` + e.map(x => `<tr><td class="ttl">${esc(x.name)}</td><td>${x.kind === 'hourly' ? `Every hour at :${String(x.minute).padStart(2, '0')}` : new Date(x.at * 1000).toLocaleString()}</td><td><span class="tag t-${x.type}">${TYPES[x.type] || x.type}</span></td><td><i class="led ${x.enabled ? 'on' : ''}"></i></td></tr>`).join(''); }
function loadWidgets() { const o = location.origin;
  $('#wCode1').textContent = `<iframe src="${o}/embed/player.html" style="border:0;width:100%;max-width:520px;height:150px" allow="autoplay"></iframe>`;
  $('#wCode2').textContent = `<iframe src="${o}/embed/nowplaying.html" style="border:0;width:100%;height:96px"></iframe>\n<iframe src="${o}/embed/request.html" style="border:0;width:100%;height:420px"></iframe>`;
  $('#wLinks').innerHTML = `<span>M3U</span><a class="glow-c" href="/listen.m3u">${o}/listen.m3u</a><span>PLS</span><a class="glow-c" href="/listen.pls">${o}/listen.pls</a><span>MP3</span><span>${NP?.streams?.mp3 || ''}</span><span>AAC</span><span>${NP?.streams?.aac || ''}</span><span>HLS</span><span>${NP?.streams?.hls || ''}</span><span>API</span><span>${o}/api/nowplaying · ${o.replace('http', 'ws')}/ws</span>`; }
function loadSettings() { $$('#themes .cap').forEach(b => { b.classList.toggle('lit', document.body.classList.contains('theme-' + b.dataset.t)); b.onclick = () => { document.body.className = document.body.className.replace(/theme-\S+/, 'theme-' + b.dataset.t); localStorage.etbTheme = b.dataset.t; loadSettings(); }; }); }
if (localStorage.etbTheme) document.body.className = document.body.className.replace(/theme-\S+/, 'theme-' + localStorage.etbTheme);
if (P.get('theme')) document.body.className = document.body.className.replace(/theme-\S+/, 'theme-' + P.get('theme'));
$('#logout').onclick = async () => { await post('/api/logout'); location.reload(); };
$('#loginF').onsubmit = async e => { e.preventDefault();
  try {
    let r;
    if (!$('#totp').hidden) r = await post('/api/auth/totp', {code:$('#totp').value.trim()});
    else r = await post('/api/auth/login', {username:$('#user').value.trim() || 'owner', password:$('#pw').value});
    if (r && r.next === '2fa') {
      if (r.methods.includes('totp')) { $('#totp').hidden = false; $('#totp').focus(); $('#loginErr').textContent = 'Enter the 6-digit code from your authenticator app'; }
      else $('#loginErr').innerHTML = 'This account uses a passkey — sign in at <a href="/studio/">/studio</a>, then come back.';
      return; }
    document.body.classList.remove('need-login'); $('#totp').hidden = true; show(location.hash.slice(1) || 'library');
  } catch (x) { $('#loginErr').textContent = /429|locked/i.test(x.message) ? 'Too many attempts — wait and try again' : 'Wrong account, password or code'; } };

/* ---------------- STREAM FIX (Live Control) ---------------- */
const OPN = {rebuffer:'Rebuffer', reconnect:'Reconnect source', restart_autodj:'Restart AutoDJ', restart_icecast:'Restart Icecast', skip:'Skip bad track', safety_on:'Safety loop ON', safety_off:'Safety loop OFF'};
const fixLog = t => { const p = $('#fixLog'); p.textContent = `${new Date().toLocaleTimeString()}  ${t}\n` + p.textContent; };
async function loadFixHealth() {
  if (!$('#p-live').classList.contains('on') && !DEMO) return;
  try { const h = await api('/api/ops/health'), m = h.system.mem || {}, l = h.liquidsoap || {}, k = h.encoder_kbps || {};
    const c = (lab, val, cls = '') => `<div class="lcd ${cls}" style="padding:6px 8px"><div class="silk">${lab}</div><div class="digits ${cls === 'green' ? 'glow-g' : cls === 'amber' ? 'glow-a' : ''}" style="font-size:14px">${val}</div></div>`;
    $('#fixHealth').innerHTML = c('BUFFER', `${h.buffer.level.toUpperCase()} · ${h.buffer.burst_seconds}s`) + c('ENCODER MP3', k.stream != null ? k.stream + ' kbps' : '—', k.stream > 100 ? 'green' : 'red')
      + c('UNDERRUNS', h.log.catchup, h.log.catchup ? 'amber' : 'green') + c('CPU', `${h.system.load[0].toFixed(2)}/${h.system.cpus}`) + c('RAM', m.total_mb ? `${m.used_mb}/${m.total_mb} MB` : '—')
      + c('LISTENERS', h.listeners) + c('AIR UPTIME', l.uptime ? `${Math.floor(l.uptime / 3600)}h ${Math.floor(l.uptime % 3600 / 60)}m` : '—', l.uptime ? 'green' : 'red') + c('SAFETY', l.forced_safety ? 'FORCED' : 'standby', l.forced_safety ? 'amber' : '');
  } catch (e) { $('#fixHealth').textContent = e.message; }
}
setInterval(loadFixHealth, 3000); loadFixHealth();
$$('#fixOps [data-op]').forEach(b => b.onclick = async () => { const op = b.dataset.op, lvl = b.dataset.level;
  const warn = op === 'restart_icecast' ? 'LAST RESORT: every listener disconnects for a few seconds (players reconnect by themselves).' : op === 'restart_autodj' ? 'The safety loop covers the restart.' : 'This is logged.';
  if (!confirm(`${OPN[op]}${lvl ? ' · ' + lvl.toUpperCase() : ''}?\n\n${warn}`)) return;
  try { const r = await post('/api/ops/' + op, {confirm:true, level:lvl}); fixLog(`${OPN[op]} ✓ ${r.result}`); } catch (e) { fixLog(`${OPN[op]} ✕ ${e.message}`); } loadFixHealth(); });
$('#autoFix').onclick = async () => { if (!confirm('AUTO FIX: rebuffer → reconnect → restart AutoDJ, stopping when the stream is healthy?')) return;
  fixLog('AUTO FIX started…'); try { const r = await post('/api/ops/autofix', {confirm:true}); r.steps.forEach(s => fixLog(`  ${s.step}: ${s.ok ? '✓' : '✕'} ${s.result}`)); fixLog(r.fixed ? 'AUTO FIX: healthy ✓' : 'AUTO FIX: still unhealthy — consider Restart Icecast'); } catch (e) { fixLog('AUTO FIX failed: ' + e.message); } loadFixHealth(); };

/* ---------------- realtime ---------------- */
function connectWS() { if (DEMO) return; const ws = new WebSocket(location.origin.replace('http', 'ws') + '/ws');
  ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.type === 'nowplaying') { setNP(m.data); if ($('#p-library').classList.contains('on')) loadHist(); }
    if (m.type === 'listeners') setListeners(m.data.current, m.data.peak_today, m.data.peak_all_time);
    if (m.type === 'geo' && $('#p-listeners').classList.contains('on')) loadGeo();
    if (m.type === 'kill') applyMode(m.data.mode, m.data.live_connected);
    if (m.type === 'live') { LIVE = m.data.connected; applyMode(MODE, LIVE); }
    if (m.type === 'queue' && $('#p-library').classList.contains('on')) loadQueue(); };
  ws.onclose = () => setTimeout(connectWS, 2000); }
(async () => { try { setNP(await api('/api/nowplaying')); const h = await api('/api/health'); $('#ledIce').className = 'led ' + (h.icecast ? 'on' : 'on red'); $('#ledLiq').className = 'led ' + (h.liquidsoap ? 'on' : 'on red'); } catch (e) {}
  connectWS(); show(location.hash.slice(1) || 'library'); if (!location.hash.includes('library')) loadStorage(); if (P.has('killopen')) $$('.bigkill .kill').forEach(k => k.classList.add('open')); })();

/* ---------------- listeners: counter pulse + world map ---------------- */
let LAST_LIS = null, GEO = {now:[]}, GEO_DAYS = 1, MAP_RAF = 0;
const MAPB = {lat0:84, lat1:-58};
function setListeners(cur, peak, all) {
  const box = $('#lisBox'); $('#lis').textContent = cur.toLocaleString('en-US'); $('#peak').textContent = (peak ?? 0).toLocaleString('en-US');
  if (all != null) $('#peakAll').textContent = all.toLocaleString('en-US');
  if (LAST_LIS != null && cur !== LAST_LIS) { const up = cur > LAST_LIS; box.classList.remove('join', 'leave'); void box.offsetWidth;
    box.classList.add(up ? 'join' : 'leave'); $('#lisDelta').textContent = (up ? '+' : '−') + Math.abs(cur - LAST_LIS); }
  LAST_LIS = cur;
  if ($('#gNow')) { $('#gNow').textContent = cur.toLocaleString('en-US'); $('#gPeak').textContent = (peak ?? 0).toLocaleString('en-US'); if (all != null) $('#gAll').textContent = all.toLocaleString('en-US'); }
}
const segbar = (frac, n = 22, hot = .8) => `<div class="seg">${Array.from({length:n}, (_, i) => `<i class="${i < Math.max(1, Math.round(frac * n)) ? 'on' + (i / n >= hot ? ' hot' : '') : ''}"></i>`).join('')}</div>`;
async function loadGeo() {
  const g = await api(`/api/listeners/geo?days=${GEO_DAYS}`); GEO = g;
  const mxC = Math.max(1, ...g.top_countries.map(c => c.sessions)), mxT = Math.max(1, ...g.top_cities.map(c => c.sessions)), mxR = Math.max(1, ...g.regions.map(r => r.sessions));
  const cnt = g.now.filter(p => p.lat != null).length;
  $('#mapInfo').textContent = `${g.listeners_now.toLocaleString('en-US')} LISTENING · ${cnt} CITIES · ${new Set(g.now.map(p => p.country)).size} COUNTRIES`;
  $('#gCountries').innerHTML = g.top_countries.slice(0, 7).map(c => `<div class="bar"><span class="cc">${esc(c.country)}</span><span class="nm">${esc(c.country_name)}</span>${segbar(c.sessions / mxC)}<span class="v">${c.sessions.toLocaleString('en-US')}</span></div>`).join('');
  $('#gCities').innerHTML = g.top_cities.slice(0, 7).map(c => `<div class="bar"><span class="cc">${esc(c.country)}</span><span class="nm">${esc(c.city)}</span>${segbar(c.sessions / mxT)}<span class="v">${c.sessions.toLocaleString('en-US')}</span></div>`).join('');
  $('#gRegions').innerHTML = g.regions.slice(0, 6).map(r => `<div class="bar"><span class="cc">${esc(r.continent)}</span><span class="nm">${esc(r.name)}</span>${segbar(r.sessions / mxR, 16)}<span class="v">${r.sessions.toLocaleString('en-US')}</span></div>`).join('');
  const mxH = Math.max(1, ...g.sessions_histogram.map(b => b.n)), N = 14;
  $('#gHist').innerHTML = g.sessions_histogram.map(b => `<div class="col"><span class="n">${b.n.toLocaleString('en-US')}</span><div class="stack">${Array.from({length:N}, (_, i) => `<i class="${i < Math.round(b.n / mxH * N) ? 'on' : ''}"></i>`).join('')}</div><span class="l">${esc(b.bucket)}</span></div>`).join('');
  if (!MAP_RAF) MAP_RAF = requestAnimationFrame(drawMap);
}
function mapRect() { // the dot image is object-fit:contain inside .globe — find its box
  const el = $('#globe'), W = el.clientWidth, H = el.clientHeight, ar = 1600 / 631;
  const w = Math.min(W, H * ar), h = w / ar; return {W, H, x:(W - w) / 2, y:(H - h) / 2, w, h};
}
function project(lat, lon, r) { return [r.x + (lon + 180) / 360 * r.w, r.y + (MAPB.lat0 - lat) / (MAPB.lat0 - MAPB.lat1) * r.h]; }
function drawMap(ts) {
  MAP_RAF = 0; const page = $('#p-listeners'); if (!page.classList.contains('on')) return;
  const c = $('#mapc'), r = mapRect(), dpr = devicePixelRatio || 1;
  if (c.width !== r.W * dpr) { c.width = r.W * dpr; c.height = r.H * dpr; }
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.W, r.H);
  const t = (ts || 0) / 1000;
  // slow scan beam
  const sx = r.x + ((t * 0.06) % 1) * r.w; const gr = x.createLinearGradient(sx - 80, 0, sx, 0);
  gr.addColorStop(0, 'rgba(92,219,255,0)'); gr.addColorStop(1, 'rgba(92,219,255,.045)'); x.fillStyle = gr; x.fillRect(sx - 80, r.y, 80, r.h);
  x.fillStyle = 'rgba(160,240,255,.14)'; x.fillRect(sx, r.y, 1, r.h);
  x.globalCompositeOperation = 'lighter';
  const pts = GEO.now.filter(p => p.lat != null);
  pts.forEach((p, i) => {
    const [px, py] = project(p.lat, p.lon, r); const s = 2.2 + Math.sqrt(p.listeners) * 1.15 * (r.w / 1100);
    const ph = (t * 0.55 + i * 0.137) % 1; // expanding ring
    x.strokeStyle = `rgba(255,190,80,${0.55 * (1 - ph)})`; x.lineWidth = 1.4; x.beginPath(); x.arc(px, py, s + ph * s * 3.2, 0, 7); x.stroke();
    const br = 0.82 + 0.18 * Math.sin(t * 3 + i);
    const g = x.createRadialGradient(px, py, 0, px, py, s * 3.4); g.addColorStop(0, `rgba(255,210,120,${0.55 * br})`); g.addColorStop(.35, `rgba(255,150,30,${0.28 * br})`); g.addColorStop(1, 'rgba(255,120,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, s * 3.4, 0, 7); x.fill();
    const core = x.createRadialGradient(px, py, 0, px, py, s); core.addColorStop(0, '#fff'); core.addColorStop(.45, '#ffe2a0'); core.addColorStop(1, 'rgba(255,170,40,.9)');
    x.fillStyle = core; x.beginPath(); x.arc(px, py, s, 0, 7); x.fill();
  });
  x.globalCompositeOperation = 'source-over';
  // labels for the biggest cities (greedy placement, skip any that would collide)
  x.font = '700 11px Rajdhani'; x.textBaseline = 'middle'; const placed = [];
  pts.slice().sort((a, b) => b.listeners - a.listeners).forEach(p => { if (placed.length >= 7) return;
    const [px, py] = project(p.lat, p.lon, r); const s = 2.2 + Math.sqrt(p.listeners) * 1.15 * (r.w / 1100);
    const tx = `${p.city.toUpperCase()} · ${p.listeners}`, w = x.measureText(tx).width + 12;
    for (const [dx, dy, al] of [[1, -1, 0], [1, 1, 0], [-1, -1, 1], [-1, 1, 1]]) {
      const lx = al ? px - s - 22 - w : px + s + 22, ly = py + dy * (s + 14) - 8;
      const box = [lx, ly, w, 17]; if (lx < r.x || lx + w > r.x + r.w || ly < r.y) continue;
      if (placed.some(b => !(box[0] > b[0] + b[2] + 4 || box[0] + box[2] + 4 < b[0] || box[1] > b[1] + b[3] + 3 || box[1] + box[3] + 3 < b[1]))) continue;
      if (pts.some(q => { const [qx, qy] = project(q.lat, q.lon, r); return qx > lx - 3 && qx < lx + w + 3 && qy > ly - 3 && qy < ly + 20; })) continue;
      placed.push(box);
      x.strokeStyle = 'rgba(255,200,110,.55)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px + (al ? -s : s) * .8, py + dy * s * .8); x.lineTo(al ? lx + w : lx, ly + 8.5); x.stroke();
      x.fillStyle = 'rgba(6,8,12,.78)'; x.fillRect(lx, ly, w, 17); x.fillStyle = 'rgba(255,176,40,.9)'; x.fillRect(al ? lx + w - 2 : lx, ly, 2, 17);
      x.fillStyle = '#ffe2a0'; x.shadowColor = '#ffb028'; x.shadowBlur = 6; x.fillText(tx, lx + 7, ly + 9); x.shadowBlur = 0; return; } });
  MAP_RAF = requestAnimationFrame(drawMap);
}
$('#globe')?.addEventListener('mousemove', e => { const r = mapRect(), b = $('#globe').getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
  const hit = GEO.now.filter(p => p.lat != null).find(p => { const [px, py] = project(p.lat, p.lon, r); return Math.hypot(px - mx, py - my) < 10 + Math.sqrt(p.listeners); });
  const tip = $('#mapTip'); if (!hit) { tip.style.display = 'none'; return; }
  tip.innerHTML = `<b>${hit.listeners}</b> listening · ${esc(hit.city)}, ${esc(hit.country_name || hit.country)}${hit.avg_minutes ? ` · avg ${hit.avg_minutes} min` : ''}`; tip.style.display = 'block'; tip.style.left = (mx + 14) + 'px'; tip.style.top = (my - 10) + 'px'; });
$$('#geoDays button').forEach(b => b.onclick = () => { $$('#geoDays button').forEach(x => x.classList.toggle('lit', x === b)); GEO_DAYS = +b.dataset.v; loadGeo(); });
if (DEMO) document.body.classList.add('demo');
if (DEMO) setInterval(() => { if (LAST_LIS == null) return; const d = [3, -1, 2, 1, -2, 4][Math.floor(Date.now() / 3000) % 6]; setListeners(LAST_LIS + d, 1173, 2406); }, 3000);

/* UI size toggle (Compact/Normal), remembered */
(function () { const b = document.getElementById('uiSize'); if (!b) return; const root = document.documentElement;
  const paint = () => { b.textContent = 'UI size: ' + (root.classList.contains('ui-compact') ? 'Compact' : 'Normal'); };
  b.onclick = () => { const on = root.classList.toggle('ui-compact'); try { localStorage.setItem('ui.size', on ? 'compact' : 'normal'); } catch (e) {} paint(); };
  paint(); })();
