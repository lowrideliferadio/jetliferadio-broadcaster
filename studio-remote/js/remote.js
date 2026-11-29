/* ET Broadcaster studio remote — phone-first owner console. Same-origin with the API (cookies never cross sites). */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const Q = new URLSearchParams(location.search);
  const SITE_URL = Q.get('site') || localStorage.getItem('etb.siteUrl') || 'https://lowrideliferadio.github.io/jetliferadio-site';   // Jet Life public site (GitHub Pages preview until jetliferadio.com)
  if (Q.get('site')) localStorage.setItem('etb.siteUrl', Q.get('site'));
  const S = {me: null, state: null, view: 'air', site: null, draft: null, defaults: null};
  const mmss = s => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const hm = ts => new Date(ts * 1000).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  const fmtB = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : (b / 1e6).toFixed(0) + ' MB';

  async function api(path, opt = {}) {
    const o = {method: opt.method || 'GET', credentials: 'same-origin', headers: {'X-ETB': '1', ...(opt.headers || {})}};
    if (opt.json !== undefined) { o.body = JSON.stringify(opt.json); o.headers['Content-Type'] = 'application/json'; }
    else if (opt.body !== undefined) o.body = opt.body;
    const r = await fetch(path, o);
    if (r.status === 401 && !path.startsWith('/api/auth')) { showLogin(); throw new Error('signed out'); }
    const j = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
    if (!r.ok) throw new Error((j && j.detail) || r.statusText);
    return j;
  }
  function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = 'toast on' + (bad ? ' bad' : ''); clearTimeout(e._t); e._t = setTimeout(() => e.className = 'toast', 3200); }
  function confirmSheet(title, body, okLabel = 'CONFIRM', danger = false) {
    return new Promise(res => { const sh = $('#sheet'); sh.hidden = false;
      sh.innerHTML = `<div class="sheet-in"><b>${esc(title)}</b><p>${esc(body)}</p><div class="row"><button class="key ghost" data-x="0">CANCEL</button><button class="key ${danger ? 'red' : 'blue'}" data-x="1">${esc(okLabel)}</button></div></div>`;
      sh.onclick = e => { const b = e.target.closest('[data-x]'); if (!b && e.target !== sh) return; sh.hidden = true; res(b ? b.dataset.x === '1' : false); }; });
  }

  /* ---------------- VFD header ---------------- */
  let hv = null, lv = null, t0 = performance.now();
  function seg(v, txt, x, y, h, col, n) { v.seg(txt.padEnd(n).slice(0, n), x, y, h, col, {ghost: 0.08}); }
  function scroll(txt, n, t) { if (txt.length <= n) return txt; const s = txt + '     '; const o = Math.floor(t * 4) % s.length; return (s + s).slice(o, o + n); }
  function drawHead() {
    requestAnimationFrame(drawHead); const t = (performance.now() - t0) / 1000;
    if (lv && !$('#login').hidden) { lv.begin('#020406'); seg(lv, scroll('JET LIFE STUDIO · SECURE ACCESS', 20, t), 14, 26, 44, '#53f0ff', 20); lv.label('JET LIFE RADIO', 16, 100, 13, '#c9a24a', 'left', 0.9); lv.label('TLS · ARGON2 · 2FA', 584, 100, 13, '#6dff8a', 'right', 0.9); lv.end(0.8); }
    if (!hv || $('#app').hidden || !S.state) return;
    const st = S.state, n = st.now.now || {}, v = hv; v.begin('#020406');
    const col = st.air.mode === 'off' ? '#ff4f6a' : st.air.mode === 'safe' ? '#ffb84a' : '#6dff8a';
    v.label(st.air.mode === 'off' ? 'OFF AIR' : st.now.live ? 'LIVE' : st.air.mode === 'safe' ? 'SAFE' : 'AUTO DJ', 14, 18, 15, col);
    v.label(`${st.listeners.current} LISTENING`, 746, 18, 15, '#53f0ff', 'right');
    seg(v, scroll(`${n.artist ? n.artist + ' - ' : ''}${n.title || 'JET LIFE RADIO'}`.toUpperCase(), 22, t), 14, 40, 44, col, 22);
    const el = (n.elapsed || 0) + (Date.now() / 1000 - S.stateAt), d = n.duration || 0;
    v.box(14, 104, 600, 6, '#2f9bff', 0.18, true); if (d) v.box(14, 104, 600 * Math.min(1, el / d), 6, '#2f9bff', 1, true);
    v.label(d ? `${mmss(el)} / ${mmss(d)}` : 'LIVE', 746, 108, 14, '#ffb84a', 'right'); v.end(0.85);
    const pb = $('#npBar'); if (pb && d) pb.style.width = Math.min(100, el / d * 100) + '%';
    const tm = $('#npTime'); if (tm) tm.textContent = d ? `${mmss(el)} / ${mmss(d)} · ${mmss(Math.max(0, d - el))} left` : '';
  }

  /* ---------------- login (password → TOTP or passkey) ---------------- */
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; if (!lv) lv = new VFD($('#loginVfd'), 600, 120); setTimeout(() => lv.resize(), 50); }
  async function passkeyLogin() {
    try {
      const {id, options} = await api('/api/auth/passkey/options', {method: 'POST', json: {}});
      options.challenge = unb64u(options.challenge); (options.allowCredentials || []).forEach(c => c.id = unb64u(c.id));
      const cred = await navigator.credentials.get({publicKey: options});
      const r = cred.response;
      await api('/api/auth/passkey/verify', {method: 'POST', json: {id, credential: {id: cred.id, rawId: b64u(cred.rawId), type: cred.type,
        response: {clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.authenticatorData), signature: b64u(r.signature), userHandle: r.userHandle ? b64u(r.userHandle) : null}}}});
      start();
    } catch (e) { $('#lMsg').textContent = 'Passkey sign-in failed: ' + e.message; }
  }
  $('#pkBtn').onclick = passkeyLogin; $('#pk2Btn').onclick = passkeyLogin;
  $('#pwForm').onsubmit = async e => { e.preventDefault(); $('#lMsg').textContent = '';
    try { const r = await api('/api/auth/login', {method: 'POST', json: {username: $('#lUser').value, password: $('#lPass').value}}); $('#lPass').value = '';
      if (r.next === '2fa') { $('#pwForm').hidden = true; $('#totpForm').hidden = !r.methods.includes('totp') && false; $('#lCode').hidden = !r.methods.includes('totp');
        $('#pk2Btn').hidden = !r.methods.includes('passkey'); $('#totpForm').hidden = false; (r.methods.includes('totp') ? $('#lCode') : $('#pk2Btn')).focus(); }
      else start();
    } catch (err) { $('#lMsg').textContent = err.message === 'sign-in failed' ? 'Wrong account or password.' : err.message; } };
  $('#totpForm').onsubmit = async e => { e.preventDefault();
    try { await api('/api/auth/totp', {method: 'POST', json: {code: $('#lCode').value}}); start(); } catch (err) { $('#lMsg').textContent = 'Code not accepted — try the next one.'; $('#lCode').value = ''; } };

  /* ---------------- app shell ---------------- */
  async function start() {
    try { S.me = await api('/api/auth/me'); } catch (e) { return showLogin(); }
    $('#login').hidden = true; $('#app').hidden = false; $('#menuUser').textContent = S.me.user.toUpperCase() + (S.me.role === 'dj' ? ' · DJ' : '');
    document.body.classList.toggle('is-dj', S.me.role !== 'owner');
    if (!hv) hv = new VFD($('#headVfd'), 760, 132); setTimeout(() => hv.resize(), 50);
    await refresh(); connectWs(); go(location.hash.slice(1) || 'air');
  }
  addEventListener('resize', () => { hv && hv.resize(); lv && lv.resize(); });
  function go(v) {
    if (!$(`[data-view="${v}"]`)) v = 'air'; S.view = v; location.hash = v;
    $$('[data-view]').forEach(s => s.hidden = s.dataset.view !== v); $$('.fkeys button').forEach(b => b.classList.toggle('on', b.dataset.go === v));
    ({lib: loadLib, pl: loadPl, vid: loadVid, fix: loadHealth, set2: loadSettings}[v] || (() => {}))();
  }
  $$('.fkeys button').forEach(b => b.onclick = () => go(b.dataset.go));

  async function refresh() { S.state = await api('/api/remote/state'); S.stateAt = Date.now() / 1000; render(); }
  let rT = 0; const soon = () => { clearTimeout(rT); rT = setTimeout(() => refresh().catch(() => {}), 250); };
  function connectWs() {
    const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws/admin'); let alive = false;
    ws.onopen = () => { alive = true; $('#sWs').className = 'pill ok'; };
    ws.onmessage = e => { const m = JSON.parse(e.data);
      if (m.type === 'listeners' && S.state) { S.state.listeners = {current: m.data.current, peak_today: m.data.peak_today, peak_all_time: m.data.peak_all_time}; renderLis(); }
      else if (m.type === 'studio' && S.state) { S.state.studio = m.data; renderStudio(); }
      else if (m.type === 'ops') { log(`${m.data.action}: ${m.data.result}`); }
      else if (m.type === 'videos' && S.view === 'vid') loadVid();
      else if (['nowplaying', 'queue', 'kill', 'live'].includes(m.type)) soon(); };
    ws.onclose = () => { $('#sWs').className = 'pill bad'; setTimeout(connectWs, alive ? 1000 : 4000); };
    setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000);
  }
  setInterval(() => !$('#app').hidden && refresh().catch(() => {}), 15000);

  function renderLis() { const l = S.state.listeners; $('#lisNow').textContent = l.current; $('#lisPeak').textContent = l.peak_today; $('#lisAll').textContent = l.peak_all_time; }
  function render() {
    const st = S.state, n = st.now.now || {};
    $('#npTitle').textContent = n.title || '—'; $('#npArtist').textContent = n.artist || ''; $('#npSrc').textContent = st.now.live ? 'LIVE' : (st.show ? 'SHOW · ' + st.show.name : 'AUTO DJ');
    $('#npArt').style.backgroundImage = n.art ? `url(${n.art})` : ''; renderLis();
    $('#sAir').className = 'pill ' + (st.air.mode === 'off' ? 'bad' : st.air.mode === 'safe' ? 'warn' : 'ok'); $('#sAir').textContent = 'AIR · ' + st.air.mode.toUpperCase();
    $('#sLive').className = 'pill ' + (st.air.live_connected ? 'ok' : ''); $('#restoreBtn').hidden = st.air.mode === 'normal';
    renderStudio(); renderSet(); renderRot();
  }
  function renderStudio() {
    const s = S.state.studio, box = $('#studioCard'); $('#sStudio').className = 'pill ' + (s.connected ? 'ok' : '');
    if (!s.connected) { box.innerHTML = '<p class="muted">The Mac studio app is not connected. When it is open and linked, its decks and GO LIVE show up here.</p>'; return; }
    const d = (s.status && s.status.decks) || {}, live = (s.status && s.status.live) || {};
    box.innerHTML = ['A', 'B'].map(k => { const x = d[k] || {}; return `<div class="deckrow"><b>DECK ${k}</b><span>${esc(x.title || '—')}</span><i class="${x.playing ? 'on' : ''}">${x.killed ? 'KILLED' : x.playing ? 'PLAYING' : 'STOPPED'}</i>
      <div class="row"><button class="key sm" data-cmd="deck.play" data-deck="${k}">▶ PLAY</button><button class="key sm" data-cmd="deck.stop" data-deck="${k}">■ STOP</button><button class="key sm red" data-cmd="deck.kill" data-deck="${k}">KILL (spin-down)</button></div></div>`; }).join('')
      + `<div class="deckrow"><b>GO LIVE</b><span>${live.on ? 'ON AIR from the Mac' : 'Off'}</span><i class="${live.on ? 'on' : ''}">${live.on ? 'LIVE' : 'READY'}</i>
      <div class="row"><button class="key sm blue" data-cmd="golive.start">GO LIVE</button><button class="key sm" data-cmd="golive.stop">END LIVE</button><button class="key sm" data-cmd="mic.${(s.status && s.status.mic) ? 'off' : 'on'}">MIC ${(s.status && s.status.mic) ? 'OFF' : 'ON'}</button></div></div>`;
  }
  $('#studioCard').onclick = async e => { const b = e.target.closest('[data-cmd]'); if (!b) return;
    if (/kill|golive/.test(b.dataset.cmd) && !await confirmSheet(b.textContent.trim(), 'Send this to the Mac studio app now?', 'SEND', b.dataset.cmd.includes('kill'))) return;
    try { const r = await api('/api/studio/cmd', {method: 'POST', json: {cmd: b.dataset.cmd, deck: b.dataset.deck}}); toast(r.ok ? 'Done on the Mac' : 'Mac said: ' + r.detail, !r.ok); } catch (err) { toast(err.message, true); } };

  /* KILL: tap = safe, hold 2 s = off air (server-side, logged) */
  (function () { const k = $('#killBtn'); let tm = 0, held = false;
    const down = e => { e.preventDefault(); held = false; k.classList.add('arm'); tm = setTimeout(async () => { held = true; k.classList.remove('arm'); k.classList.add('fired');
      try { await api('/api/kill', {method: 'POST', json: {stage: 'off', reason: 'remote hold'}}); toast('OFF AIR'); } catch (err) { toast(err.message, true); } soon(); }, 2000); };
    const up = async () => { clearTimeout(tm); k.classList.remove('arm'); if (held) { setTimeout(() => k.classList.remove('fired'), 800); return; }
      try { await api('/api/kill', {method: 'POST', json: {stage: 'safe', reason: 'remote tap'}}); toast('SAFE: live + mic cut, AutoDJ on air'); } catch (err) { toast(err.message, true); } soon(); };
    k.addEventListener('pointerdown', down); k.addEventListener('pointerup', up); k.addEventListener('pointerleave', () => { clearTimeout(tm); k.classList.remove('arm'); }); })();
  $('#restoreBtn').onclick = async () => { if (!await confirmSheet('RESTORE', 'Return to normal operation?', 'RESTORE')) return; await api('/api/kill', {method: 'POST', json: {stage: 'restore', reason: 'remote'}}); soon(); };

  $$('[data-do]').forEach(b => b.onclick = async () => { const a = b.dataset.do;
    try { if (a === 'skip') await api('/api/skip', {method: 'POST', json: {}});
      else { const r = await api('/api/remote/jingle', {method: 'POST', json: {type: a === 'id' ? 'id' : 'jingle', now: a === 'jinglenow'}}); toast(`${r.track.title} ${a === 'jinglenow' ? 'now' : 'next'}`); }
      soon(); } catch (err) { toast(err.message, true); } });

  /* ---------------- set list ---------------- */
  function li(r, extra = '') { return `<li data-id="${r.id ?? ''}" data-tid="${r.track_id ?? r.id ?? ''}"><span class="grip" aria-hidden="true">⋮⋮</span><div class="t"><b>${esc(r.title)}</b><span>${esc(r.artist || '')}${r.type && r.type !== 'music' ? ' · ' + r.type.toUpperCase() : ''}</span></div>${extra}</li>`; }
  function renderSet() {
    const st = S.state;
    $('#queue').innerHTML = st.queue.length ? st.queue.map(r => li(r, `<small class="eta">${hm(r.eta)}</small><button class="ic" data-q="now" title="Play now">▶</button><button class="ic" data-q="del" title="Remove">✕</button>`)).join('')
      : '<li class="empty">Queue empty — AutoDJ is choosing (see “Up next”). Add songs above.</li>';
    $('#upcoming').innerHTML = st.upcoming.map(r => li(r, `<small class="eta">~${hm(r.eta)}</small><button class="ic" data-u="${r.track_id}" title="Lock into queue">＋</button>`)).join('');
    $('#history').innerHTML = st.history.map(r => `<li><div class="t"><b>${esc(r.title)}</b><span>${esc(r.artist || '')}</span></div><small class="eta">${hm(r.ts)} · ${r.listeners ?? 0} 👂</small></li>`).join('');
  }
  $$('[data-sub]').forEach(b => b.onclick = () => { $$('[data-sub]').forEach(x => x.classList.toggle('on', x === b)); $$('[data-sub-view]').forEach(v => v.hidden = v.dataset.subView !== b.dataset.sub); });
  $('#queue').onclick = async e => { const b = e.target.closest('[data-q]'); if (!b) return; const id = +b.closest('li').dataset.id;
    try { if (b.dataset.q === 'del') await api('/api/queue/' + id, {method: 'DELETE'}); else if (await confirmSheet('PLAY NOW', 'Cut the current song and play this now?', 'PLAY NOW')) await api('/api/remote/playnow', {method: 'POST', json: {qid: id}}); soon(); } catch (err) { toast(err.message, true); } };
  $('#upcoming').onclick = async e => { const b = e.target.closest('[data-u]'); if (b) { await api('/api/queue', {method: 'POST', json: {track_id: +b.dataset.u}}); toast('Locked into the queue'); soon(); } };
  let aT = 0; $('#addQ').oninput = () => { clearTimeout(aT); aT = setTimeout(async () => { const q = $('#addQ').value.trim(); if (!q) return $('#addList').innerHTML = '';
    const r = await api('/api/library?limit=12&q=' + encodeURIComponent(q)); $('#addList').innerHTML = r.map(t => `<li><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)} · ${t.type}</span></div><button class="ic" data-a="next" data-t="${t.id}">NEXT</button><button class="ic" data-a="end" data-t="${t.id}">＋</button><button class="ic" data-a="now" data-t="${t.id}">▶</button></li>`).join(''); }, 220); };
  $('#addList').onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; const t = +b.dataset.t;
    if (b.dataset.a === 'now') { if (!await confirmSheet('PLAY NOW', 'Cut the current song and play this now?', 'PLAY NOW')) return; await api('/api/remote/playnow', {method: 'POST', json: {track_id: t}}); }
    else await api('/api/queue', {method: 'POST', json: {track_id: t, position: b.dataset.a === 'next' ? 0 : null}});
    toast('Added'); $('#addQ').value = ''; $('#addList').innerHTML = ''; soon(); };

  /* drag to reorder (touch + mouse, grip handle) */
  function dragList(ol, onDrop) {
    ol.addEventListener('pointerdown', e => { const g = e.target.closest('.grip'); if (!g) return; const item = g.closest('li'); e.preventDefault();
      item.classList.add('dragging'); g.setPointerCapture(e.pointerId); const y0 = e.clientY;
      const move = ev => { item.style.transform = `translateY(${ev.clientY - y0}px)`; const others = [...ol.children].filter(x => x !== item);
        const tgt = others.find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
        others.forEach(x => x.classList.toggle('drop-before', x === tgt)); item._tgt = tgt || null; };
      const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); item.style.transform = ''; item.classList.remove('dragging');
        [...ol.children].forEach(x => x.classList.remove('drop-before')); ol.insertBefore(item, item._tgt); onDrop([...ol.children].map(x => +x.dataset.id).filter(Boolean)); };
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); });
  }
  dragList($('#queue'), async order => { await api('/api/queue/order', {method: 'PUT', json: {order}}); soon(); });

  /* ---------------- rotation ---------------- */
  async function renderRot() {
    const r = S.state.rotation; const [pls, pbs] = await Promise.all([api('/api/playlists'), api('/api/playblocks')]); S.pls = pls; S.pbs = pbs;
    $('#rotSel').innerHTML = pbs.map(b => `<option value="pb:${b.id}">Playblock · ${esc(b.name)}</option>`).join('') + pls.map(p => `<option value="pl:${p.id}">Playlist · ${esc(p.name)} (${p.n})</option>`).join('');
    $('#rotInfo').textContent = r && (r.playblock_id || r.playlist_id) ? `Override on: ${r.playblock_id ? 'playblock ' + (pbs.find(b => b.id === r.playblock_id) || {}).name : 'playlist ' + (pls.find(p => p.id === r.playlist_id) || {}).name}${r.until ? ' until ' + hm(r.until) : ''}`
      : `Following the schedule${S.state.show ? ' — ' + S.state.show.name : ''}.`;
  }
  $('#rotGo').onclick = async () => { const [k, id] = $('#rotSel').value.split(':'); await api('/api/rotation', {method: 'PUT', json: k === 'pb' ? {playblock_id: +id} : {playlist_id: +id}}); toast('Rotation switched'); soon(); };
  $('#rotClear').onclick = async () => { await api('/api/rotation', {method: 'PUT', json: {}}); toast('Back to the schedule'); soon(); };

  /* ---------------- library + resumable uploads ---------------- */
  async function loadLib() {
    const [rows, tree] = await Promise.all([api(`/api/library?limit=100&q=${encodeURIComponent($('#libQ').value)}${$('#libType').value ? '&type=' + $('#libType').value : ''}`), api('/api/library/tree')]);
    const s = tree.storage; $('#storage').innerHTML = meter('Music storage', s.used_bytes, s.quota_bytes, s.disk_free_bytes, `${tree.total} files`);
    $('#lib').innerHTML = rows.map(t => `<li data-tid="${t.id}"><div class="art sm" style="${t.has_art ? `background-image:url(/api/art/${t.id})` : ''}"></div><div class="t"><b>${esc(t.title)}</b><span>${esc(t.artist)} · ${mmss(t.duration)}${t.bpm ? ' · ' + Math.round(t.bpm) + ' BPM' : ''}${t.lufs ? ' · ' + t.lufs.toFixed(1) + ' LUFS' : ''}${t.category ? ' · ' + esc(t.category) : ''}</span></div>
      <span class="badge ${t.rights || 'royalty'}">${(t.rights || 'royalty').replace('_', '-')}</span><button class="ic" data-l="q" title="Add to queue">＋</button><button class="ic" data-l="edit" title="Edit tags">✎</button></li>`).join('') || '<li class="empty">No tracks yet — drop files above.</li>';
  }
  function meter(label, used, quota, free, extra = '') { const p = Math.min(100, used / quota * 100);
    return `<div class="meter-h"><b>${label}</b><span>${fmtB(used)} of ${fmtB(quota)} free-tier budget · ${fmtB(free)} disk free ${extra ? '· ' + extra : ''}</span></div><div class="meter"><i style="width:${p.toFixed(1)}%" class="${p > 85 ? 'hot' : ''}"></i></div>`; }
  let lT = 0; $('#libQ').oninput = () => { clearTimeout(lT); lT = setTimeout(loadLib, 250); }; $('#libType').onchange = loadLib;
  $('#lib').onclick = async e => { const b = e.target.closest('[data-l]'); if (!b) return; const id = +b.closest('li').dataset.tid;
    if (b.dataset.l === 'q') { await api('/api/queue', {method: 'POST', json: {track_id: id}}); toast('Added to the queue'); soon(); return; }
    const [t] = (await api('/api/library?limit=1000')).filter(x => x.id === id); editTrack(t); };
  function editTrack(t) {
    const sh = $('#sheet'); sh.hidden = false; const f = ['title', 'artist', 'album', 'category', 'genre', 'year', 'bpm', 'isrc', 'label', 'composer'];
    sh.innerHTML = `<form class="sheet-in edit"><b>Edit tags</b>${f.map(k => `<label>${k}<input name="${k}" value="${esc(t[k] ?? '')}"></label>`).join('')}
      <label>type<select name="type">${['music', 'jingle', 'id', 'promo', 'sfx', 'commercial', 'news', 'interview'].map(x => `<option ${x === t.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>rights<select name="rights">${['royalty', 'royalty_free', 'owned'].map(x => `<option ${x === t.rights ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>playlist<select name="pl"><option value="">—</option>${(S.pls || []).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      <div class="row"><button type="button" class="key ghost" data-x="c">CANCEL</button><button type="button" class="key red" data-x="d">DELETE</button><button class="key blue">SAVE</button></div></form>`;
    const form = sh.querySelector('form');
    form.onsubmit = async e => { e.preventDefault(); const fd = Object.fromEntries(new FormData(form)); const pl = fd.pl; delete fd.pl;
      if (fd.bpm === '') delete fd.bpm; else fd.bpm = +fd.bpm; await api('/api/library/' + t.id, {method: 'PATCH', json: fd});
      if (pl) await api(`/api/playlists/${pl}/tracks/${t.id}`, {method: 'POST', json: {}}); sh.hidden = true; toast('Saved'); loadLib(); };
    form.onclick = async e => { const x = e.target.closest('[data-x]'); if (!x) return; if (x.dataset.x === 'c') sh.hidden = true;
      if (x.dataset.x === 'd') { sh.hidden = true; if (await confirmSheet('DELETE TRACK', `Delete “${t.title}” and its file permanently?`, 'DELETE', true)) { await api('/api/library/' + t.id, {method: 'DELETE'}); loadLib(); } } };
  }
  // resumable uploads: 4 MB chunks, fsync'd server side; on a drop we ask the server for its offset and continue
  const CHUNK = 4 * 1048576;
  async function uploadFile(file, kind) {
    const key = `etb.up:${file.name}:${file.size}:${file.lastModified}`, list = kind === 'video' ? $('#vuploads') : $('#uploads');
    const row = document.createElement('li'); row.innerHTML = `<div class="t"><b>${esc(file.name)}</b><span class="st">starting…</span></div><div class="meter"><i></i></div>`; list.prepend(row);
    const bar = row.querySelector('i'), stl = row.querySelector('.st');
    if (kind === 'video') {   // clips go through a single request (transcoded server-side)
      const fd = new FormData(); fd.append('file', file);
      await new Promise(res => { const x = new XMLHttpRequest(); x.open('POST', '/api/videos?title=' + encodeURIComponent(file.name.replace(/\.[^.]+$/, ''))); x.setRequestHeader('X-ETB', '1');
        x.upload.onprogress = e => { bar.style.width = (e.loaded / e.total * 100) + '%'; stl.textContent = `${fmtB(e.loaded)} / ${fmtB(e.total)}`; };
        x.onload = () => { stl.textContent = x.status < 300 ? 'uploaded · converting to H.264…' : 'failed: ' + x.responseText; res(); }; x.onerror = () => { stl.textContent = 'network error'; res(); }; x.send(fd); });
      loadVid(); return;
    }
    let m; const saved = localStorage.getItem(key);
    try { m = saved ? await api('/api/uploads/' + saved) : null; } catch (e) { m = null; }
    if (!m || m.status !== 'receiving') m = await api('/api/uploads', {method: 'POST', json: {name: file.name, size: file.size, type: $('#upType').value, category: $('#upCat').value || null}});
    localStorage.setItem(key, m.id); let tries = 0;
    while (m.offset < m.size) {
      try { const end = Math.min(m.size, m.offset + CHUNK);
        m = await api('/api/uploads/' + m.id, {method: 'PATCH', headers: {'Upload-Offset': String(m.offset), 'Content-Type': 'application/offset+octet-stream'}, body: file.slice(m.offset, end)});
        tries = 0; bar.style.width = (m.offset / m.size * 100) + '%'; stl.textContent = `${fmtB(m.offset)} / ${fmtB(m.size)}`;
      } catch (e) { tries++; stl.textContent = `connection dropped — resuming (${tries})…`; await new Promise(r => setTimeout(r, Math.min(15000, 1000 * 2 ** tries)));
        try { m = await api('/api/uploads/' + m.id); } catch (_) {} if (tries > 12) { stl.textContent = 'paused — reopen this page to resume'; return; } }
    }
    stl.textContent = 'checking audio (decode, loudness, BPM, duplicates)…';
    for (let i = 0; i < 600 && m.status === 'processing'; i++) { await new Promise(r => setTimeout(r, 1000)); m = await api('/api/uploads/' + m.id); }
    localStorage.removeItem(key);
    if (m.status === 'done') { row.classList.add('ok'); stl.textContent = `✓ in the library · ${m.track.lufs != null ? m.track.lufs.toFixed(1) + ' LUFS' : ''}${m.track.bpm ? ' · ' + Math.round(m.track.bpm) + ' BPM' : ''}${m.track.has_art ? ' · artwork' : ''}`; loadLib(); }
    else { row.classList.add('bad'); stl.textContent = '✕ rejected: ' + (m.reason || m.status); }
  }
  async function uploadAll(files, kind) { for (const f of files) await uploadFile(f, kind).catch(e => toast(e.message, true)); }
  function dropZone(zone, input, pick, kind) { pick.onclick = () => input.click(); input.onchange = () => uploadAll([...input.files], kind);
    zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); }; zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); uploadAll([...e.dataTransfer.files], kind); }; }
  dropZone($('#drop'), $('#files'), $('#pickFiles'), 'audio'); dropZone($('#vdrop'), $('#vfiles'), $('#vpick'), 'video');

  /* ---------------- playlists ---------------- */
  async function loadPl() {
    const [pls, pbs] = await Promise.all([api('/api/playlists'), api('/api/playblocks')]); S.pls = pls;
    $('#pls').innerHTML = pls.map(p => `<li data-pl="${p.id}"><div class="t"><b>${esc(p.name)}</b><span>${p.n} tracks · ${mmss(p.secs)}</span></div><button class="ic" data-p="open">OPEN</button><button class="ic" data-p="air">ON AIR</button></li>`).join('') || '<li class="empty">No playlists yet.</li>';
    $('#pbs').innerHTML = pbs.map(b => `<li data-pb="${b.id}"><div class="t"><b>${esc(b.name)}</b><span>${b.slots.map(s => s.type).join(' → ')}</span></div><button class="ic" data-b="air">ON AIR</button></li>`).join('');
  }
  $('#plAdd').onclick = async () => { const n = $('#plNew').value.trim(); if (!n) return; await api('/api/playlists', {method: 'POST', json: {name: n}}); $('#plNew').value = ''; loadPl(); };
  $('#pls').onclick = async e => { const b = e.target.closest('[data-p]'); if (!b) return; const id = +b.closest('li').dataset.pl;
    if (b.dataset.p === 'air') { await api('/api/rotation', {method: 'PUT', json: {playlist_id: id}}); toast('Playlist on air'); soon(); return; }
    const p = await api('/api/playlists/' + id); $('#plOpen').hidden = false; $('#plName').textContent = p.name; $('#plTracks').dataset.pl = id;
    $('#plTracks').innerHTML = p.tracks.map(t => li({...t, id: t.id}, `<button class="ic" data-r="${t.id}">✕</button>`)).join('') || '<li class="empty">Empty — add tracks from the library (✎ → playlist).</li>'; };
  $('#pbs').onclick = async e => { const b = e.target.closest('[data-b]'); if (b) { await api('/api/rotation', {method: 'PUT', json: {playblock_id: +b.closest('li').dataset.pb}}); toast('Playblock on air'); soon(); } };
  $('#plTracks').onclick = async e => { const b = e.target.closest('[data-r]'); if (!b) return; await api(`/api/playlists/${$('#plTracks').dataset.pl}/tracks/${b.dataset.r}`, {method: 'DELETE'}); b.closest('li').remove(); };
  dragList($('#plTracks'), order => api(`/api/playlists/${$('#plTracks').dataset.pl}/order`, {method: 'PUT', json: {order}}));

  /* ---------------- video clips ---------------- */
  async function loadVid() {
    const r = await api('/api/videos'); const u = r.usage; $('#vstorage').innerHTML = meter('Video storage', u.used_bytes, u.quota_bytes, u.disk_free_bytes, `${r.videos.length} clips`);
    $('#vids').innerHTML = r.videos.map(v => `<li data-id="${v.id}"><span class="grip">⋮⋮</span><div class="art sm vid" style="${v.poster ? `background-image:url(/media/videos/${v.poster})` : ''}"></div>
      <div class="t"><b>${esc(v.title)}</b><span>${v.status === 'ready' ? mmss(v.duration) + ' · ' + v.width + '×' + v.height + ' · ' + fmtB(v.size) : v.status === 'failed' ? 'failed: ' + esc(v.error || '') : 'converting…'}</span></div>
      <label class="sw"><input type="checkbox" data-v="en" ${v.enabled ? 'checked' : ''}><i></i></label><button class="ic" data-v="del">✕</button></li>`).join('') || '<li class="empty">No clips yet.</li>';
    if (r.videos.some(v => v.status === 'processing')) setTimeout(() => S.view === 'vid' && loadVid(), 3000);
  }
  $('#vids').onchange = async e => { const c = e.target.closest('[data-v=en]'); if (c) await api('/api/videos/' + c.closest('li').dataset.id, {method: 'PATCH', json: {enabled: c.checked}}); };
  $('#vids').onclick = async e => { const b = e.target.closest('[data-v=del]'); if (b && await confirmSheet('DELETE CLIP', 'Delete this clip and its files?', 'DELETE', true)) { await api('/api/videos/' + b.closest('li').dataset.id, {method: 'DELETE'}); loadVid(); } };
  dragList($('#vids'), order => api('/api/videos/order', {method: 'PUT', json: {order}}));

  /* ---------------- stream fix ---------------- */
  let hT = 0;
  async function loadHealth() {
    clearTimeout(hT); if (S.view !== 'fix') return;
    try { const h = await api('/api/ops/health'); const m = h.system.mem || {}, l = h.liquidsoap || {}, k = h.encoder_kbps || {};
      const cell = (lab, val, cls = '') => `<div class="hc ${cls}"><small>${lab}</small><b>${val}</b></div>`;
      const lg = h.log || {}, ice = h.live_ice || {}, mix = h.mix || {};
      const c60 = lg.catchup_last60 != null ? lg.catchup_last60 : lg.catchup;
      const cSec = lg.catchup_latest_seconds;
      const catchupVal = c60 == null ? '—' : (cSec != null ? `${c60} · ${cSec}s` : String(c60));
      const liveIce = (ice.status || '—');
      const swap = m.swap_used_mb != null ? m.swap_used_mb + ' MB' : '—';
      const mixVal = mix.label || 'no';
      $('#health').innerHTML = cell('BUFFER', `${h.buffer.level.toUpperCase()} · ${h.buffer.burst_seconds}s`) + cell('ENCODER MP3', k.stream != null ? k.stream + ' kbps' : '—', k.stream > 100 ? 'ok' : 'bad')
        + cell('ENCODER AAC', k['stream.aac'] != null ? k['stream.aac'] + ' kbps' : '—', k['stream.aac'] > 70 ? 'ok' : 'bad') + cell('CATCHUP 60s', catchupVal)
        + cell('ICECAST ERRORS', lg.icecast_errors, lg.icecast_errors ? 'warn' : 'ok') + cell('CPU LOAD', `${h.system.load[0].toFixed(2)} / ${h.system.cpus}`)
        + cell('RAM', m.total_mb ? `${m.used_mb} / ${m.total_mb} MB` : '—') + cell('SWAP', swap) + cell('LIVE ICE', String(liveIce).toUpperCase())
        + cell('MIXED', mixVal) + cell('LISTENERS', h.listeners) + cell('AIR UPTIME', l.uptime ? `${Math.floor(l.uptime / 3600)}h ${Math.floor(l.uptime % 3600 / 60)}m` : '—', l.uptime ? 'ok' : 'bad')
        + cell('SAFETY LOOP', l.forced_safety ? 'FORCED ON' : 'standby', l.forced_safety ? 'warn' : '');
    } catch (e) { $('#health').innerHTML = `<p class="bad">${esc(e.message)}</p>`; }
    hT = setTimeout(loadHealth, 3000);
  }
  const log = t => { const p = $('#fixLog'); p.textContent = `${new Date().toLocaleTimeString()}  ${t}\n` + p.textContent; };
  const OPN = {rebuffer: 'Rebuffer', reconnect: 'Reconnect source', restart_autodj: 'Restart AutoDJ', restart_icecast: 'Restart Icecast', skip: 'Skip track', safety_on: 'Safety loop ON', safety_off: 'Safety loop OFF'};
  $$('[data-op]').forEach(b => b.onclick = async () => { const op = b.dataset.op, lvl = b.dataset.level;
    const warn = op === 'restart_icecast' ? 'Every listener disconnects for a few seconds; their players reconnect automatically.' : op === 'restart_autodj' ? 'The safety loop covers the restart (no dead air).' : 'Logged in the station history.';
    if (!await confirmSheet(OPN[op] + (lvl ? ' · ' + lvl.toUpperCase() : ''), warn, 'DO IT', op === 'restart_icecast')) return;
    b.disabled = true; try { const r = await api('/api/ops/' + op, {method: 'POST', json: {confirm: true, level: lvl}}); log(`${OPN[op]} ✓ ${r.result}`); toast(OPN[op] + ' done'); } catch (e) { log(`${OPN[op]} ✕ ${e.message}`); toast(e.message, true); } b.disabled = false; loadHealth(); });
  $('#autofix').onclick = async () => { if (!await confirmSheet('AUTO FIX', 'First it looks at lag, the empty DJ-live check, memory, and whether two things are mixed. It will stop a failing /live poll if that is causing lag. It will not reconnect or restart the player unless the stream is actually dead.', 'RUN')) return;
    $('#autofix').disabled = true; log('AUTO FIX started…');
    try {
      const r = await api('/api/ops/autofix', {method: 'POST', json: {confirm: true}});
      const summary = r.summary || r.message || '';
      if (summary) log(summary);
      (r.steps || []).forEach(s => log(`  ${s.step}: ${s.ok ? '✓' : '✕'} ${s.result || ''}${s.kbps_after != null ? ' · ' + s.kbps_after + ' kbps' : ''}`));
      const behind = r.diagnosis && ((r.diagnosis.catchup_behind) || (r.diagnosis.catchup_latest_seconds > 0.5));
      const fixed = !!r.fixed && !behind;
      if (fixed) { log('AUTO FIX done. Lag is clear and the song is still on.'); toast('Autofix done'); }
      else { log('AUTO FIX: ' + (summary || 'The station is not fully clear yet. Autofix will not restart Icecast or skip the song.')); toast('Not fully clear yet', true); }
    } catch (e) { log('AUTO FIX failed: ' + e.message); }
    $('#autofix').disabled = false; loadHealth(); };

  /* ---------------- settings: colours, homepage, security (draft → live preview → save, undo) ---------------- */
  const getK = (o, k) => k.split('.').reduce((a, p) => a == null ? a : a[p], o);
  const setK = (o, k, v) => { const ps = k.split('.'), last = ps.pop(); ps.reduce((a, p) => a[p] = a[p] || {}, o)[last] = v; };
  // Jet Life: black / white / gold is the default look; light blue kept as an option (no red scheme).
  const SCHEMES = {'jet-black': ['#c9a24a', '#d4c4a0', '#050505', {nightrider: '#f0d48a', multicd: '#ffffff', stack: '#c9a24a', touch: '#c9a24a'}],
    'white-gold': ['#ffffff', '#c9a24a', '#050505', {nightrider: '#ffffff', multicd: '#fff1c4', stack: '#f0d48a', touch: '#ffffff'}],
    'light-blue': ['#7ec8e3', '#d8f4ff', '#050505', {nightrider: '#7ec8e3', multicd: '#d8f4ff', stack: '#7ec8e3', touch: '#7ec8e3'}],
    'chrome-blue': ['#2f8bff', '#53f0ff', '#05080f', {nightrider: '#53f0ff', multicd: '#9fe6ff', stack: '#43d8ff', touch: '#2f8bff'}]};
  const DECKN = {nightrider: 'Night Rider', multicd: 'Multi-CD', stack: 'Stack', touch: 'Touch'};
  const TARGETS = ['live', 'schedule', 'videos', 'recent', 'map', 'socials'];
  async function loadSettings() {
    const r = await api('/api/site'); S.site = r.config; S.defaults = r.defaults; S.draft = JSON.parse(JSON.stringify(r.config));
    $('#hist').innerHTML = '<option value="">History…</option>' + r.history.map(h => `<option value="${h.id}">${new Date(h.ts * 1000).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})} · ${esc(h.actor)}</option>`).join('');
    $('#schemes').innerHTML = Object.entries(SCHEMES).map(([k, v]) => `<button class="scheme" data-sc="${k}" style="--a:${v[0]};--b:${v[1]};--c:${v[2]}"><i></i><span>${k.replace('-', ' ')}</span></button>`).join('') + `<button class="scheme" data-sc="custom" style="--a:#888;--b:#444;--c:#111"><i></i><span>custom</span></button>`;
    $('#deckChecks').innerHTML = Object.entries(DECKN).map(([k, n]) => `<label class="chip"><input type="checkbox" value="${k}">${n}</label>`).join('');
    $('#deckDefault').innerHTML = Object.entries(DECKN).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
    $('#presetEd').innerHTML = S.draft.presets.map((p, i) => `<div class="pre"><b>${i + 1}</b><input data-pi="${i}" data-pf="label" maxlength="8"><select data-pi="${i}" data-pf="target">${TARGETS.map(t => `<option>${t}</option>`).join('')}</select></div>`).join('');
    fillForm(); const pv = $('#pv'); if (!pv.src) pv.src = SITE_URL.replace(/\/$/, '') + '/?preview=1'; pv.onload = pushPreview;   // no ?demo=1: the preview never shows invented listeners or cities
    api('/api/auth/me').then(me => { $('#secInfo').innerHTML = `<b>${esc(me.user)}</b> · ${me.role}<br>Authenticator (TOTP): <b>${me.totp ? 'ON' : 'off'}</b><br>Passkeys: <b>${me.passkeys.length}</b> ${me.passkeys.map(p => esc(p.name)).join(', ')}`; });
  }
  function renderSocialEd() { $('#socialEd').innerHTML = (S.draft.socials || []).map((s, i) => String(s.label || '').startsWith('_') ? '' : `<div class="pre"><input data-si="${i}" data-sf="label" value="${esc(s.label)}" placeholder="Label"><input data-si="${i}" data-sf="url" value="${esc(s.url)}" placeholder="https://…"><button type="button" class="ic" data-sdel="${i}">✕</button></div>`).join(''); }
  /* ---- background picker: presets / colour / gradient / own image or video, dim-blur-tint, desktop vs phone ---- */
  const BGP = [['night-sky', 'Night sky'], ['blackout', 'Blackout'], ['piano-black', 'Piano black'], ['gold-glow', 'Gold glow'], ['contrails', 'Contrails'],
    ['runway', 'Runway'], ['cabin', 'Cabin lights'], ['altitude', 'City from altitude'], ['cloud-deck', 'Cloud deck'], ['aluminum', 'Brushed aluminum']];   // Jet Life site presets (js/bg.js)
  const BGDEF = {type: 'preset', preset: 'night-sky', color: '#000000', color2: '#1a150c', angle: 160, url: '', dim: 0, blur: 0, overlay: '#000000', overlay_op: 0};
  S.bgDev = 'desktop';
  function bgCfg() { const d = S.draft; let b = d.background || {};
    if (!b.desktop) b = d.background = {same: true, desktop: {...BGDEF, ...(b.url ? {type: b.type === 'video' ? 'video' : 'image', url: b.url} : {})}, mobile: {...BGDEF}};
    b.mobile = b.mobile || {...b.desktop}; return b; }
  const bgCur = () => { const b = bgCfg(); return S.bgDev === 'mobile' && !b.same ? b.mobile : b.desktop; };
  function bgPreviewShape() { const w = $('.settings-wrap'), ph = !!S.bgTab && S.bgDev === 'mobile'; w.classList.toggle('bg-on', !!S.bgTab); w.classList.toggle('pv-phone', ph);
    const box = $('.pv-box'), iw = ph ? 390 : 1440; box.style.setProperty('--s', S.bgTab ? (box.clientWidth || 300) / iw : 1); }
  new ResizeObserver(() => S.bgTab && bgPreviewShape()).observe(document.querySelector('.pv-box'));
  function renderBg() {
    if (!$('#bgPresets').children.length) $('#bgPresets').innerHTML = BGP.map(([k, n]) => `<button type="button" class="bgp" data-bgp="${k}"><i style="background-image:url('${SITE_URL.replace(/\/$/, '')}/assets/bg/thumbs/${k}.webp')"></i><span>${n}</span></button>`).join('');
    const b = bgCfg(), c = bgCur(), lockedPhone = S.bgDev === 'mobile' && b.same;
    $('#bgSame').checked = b.same; $$('[data-bgdev]').forEach(x => x.classList.toggle('on', x.dataset.bgdev === S.bgDev));
    $$('[data-bgtype]').forEach(x => x.classList.toggle('on', x.dataset.bgtype === c.type));
    $$('[data-bgpane]').forEach(p => p.hidden = !p.dataset.bgpane.split(' ').includes(c.type));
    $$('.bgp').forEach(x => x.classList.toggle('on', c.type === 'preset' && x.dataset.bgp === c.preset));
    $$('[data-bgk]').forEach(el => el.value = c[el.dataset.bgk]);
    $$('[data-bgo]').forEach(o => o.textContent = o.dataset.bgo === 'kind' ? (c.type === 'video' ? 'VIDEO' : 'IMAGE') : o.dataset.bgo === 'angle' ? c.angle + '°' : o.dataset.bgo === 'blur' ? c.blur + ' px' : c[o.dataset.bgo] + ' %');
    $('#bgUrl').textContent = c.url ? 'Using: ' + c.url.split('/').pop() : 'No file yet. JPG/PNG/WebP or MP4/WebM, max 25 MB. Videos play muted and loop.';
    $('[data-st-view="bg"]').classList.toggle('locked', lockedPhone); bgPreviewShape(); if ($('#bgSw')) renderQuickBg();
  }
  const bgEdit = () => { const b = bgCfg(); if (S.bgDev === 'mobile' && b.same) { b.same = false; b.mobile = JSON.parse(JSON.stringify(b.desktop)); } return bgCur(); };
  $('[data-st-view="bg"]').addEventListener('click', e => { const t = e.target;
    const dv = t.closest('[data-bgdev]'); if (dv) { S.bgDev = dv.dataset.bgdev; renderBg(); pushPreview(); return; }
    const ty = t.closest('[data-bgtype]'); if (ty) { bgEdit().type = ty.dataset.bgtype; renderBg(); changed(); return; }
    const pr = t.closest('[data-bgp]'); if (pr) { const c = bgEdit(); c.type = 'preset'; c.preset = pr.dataset.bgp; renderBg(); changed(); return; }
    if (t.closest('#bgUpload')) { $('#bgFile').accept = bgCur().type === 'video' ? 'video/mp4,video/webm' : 'image/png,image/jpeg,image/webp'; $('#bgFile').click(); } });
  $('[data-st-view="bg"]').addEventListener('input', e => { const el = e.target;
    if (el.id === 'bgSame') { const b = bgCfg(); b.same = el.checked; if (!b.same) b.mobile = JSON.parse(JSON.stringify(b.desktop)); renderBg(); changed(); return; }
    if (el.dataset.bgk) { const c = bgEdit(); c[el.dataset.bgk] = el.type === 'range' ? +el.value : el.value; renderBg(); } });
  $('#bgFile').onchange = async () => { const f = $('#bgFile').files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); toast('Uploading…');
    try { const r = await api('/api/site/asset', {method: 'POST', body: fd}); const c = bgEdit(); c.type = /mp4|webm/.test(r.kind) ? 'video' : 'image'; c.url = r.url; renderBg(); changed(); toast('Uploaded — preview updated, SAVE to publish'); }
    catch (e) { toast(e.message, true); } $('#bgFile').value = ''; };
  /* ---- quick page background colour (sets Background → Colour for desktop + phone) and the deck picture ---- */
  const SW = [['#7ec8e3', 'Light blue'], ['#0b1220', 'Midnight'], ['#000000', 'Black'], ['#0d2a4a', 'Navy'], ['#2a0845', 'Purple'], ['#0f3d3e', 'Teal'], ['#2b2f36', 'Steel'], ['#14301c', 'Green']];
  function quickBgColour(v) { v = String(v).toLowerCase(); const b = bgCfg(); b.same = true; b.desktop = {...BGDEF, ...b.desktop, type: 'color', color: v}; b.mobile = JSON.parse(JSON.stringify(b.desktop));
    S.draft.theme.bg = v; S.draft.theme.scheme = 'custom'; fillForm(); changed(); toast('Background colour set — tap SAVE & PUBLISH'); }
  function renderQuickBg() { const c = bgCfg().desktop, on = c.type === 'color' ? c.color : '';
    $('#bgSw').innerHTML = SW.map(([v, n]) => `<button type="button" class="sw${on === v ? ' on' : ''}" data-sw="${v}" style="background:${v}">${n}</button>`).join('');
    $('#bgQuick').value = on || (c.type === 'gradient' ? c.color : S.draft.theme.bg || '#0b1220');
    $('#bgQuickNote').textContent = on ? 'Now: solid colour ' + on : 'Now: ' + (c.type === 'preset' ? 'preset “' + c.preset + '”' : c.type) + ' (from the Background tab)'; }
  $('#bgSw').onclick = e => { const b = e.target.closest('[data-sw]'); if (b) quickBgColour(b.dataset.sw); };
  $('#bgQuick').addEventListener('change', e => { e.stopPropagation(); quickBgColour(e.target.value); });
  $('#bgQuick').addEventListener('input', e => e.stopPropagation());
  const HERO_KEY = '_hero', HERO_DEF = () => SITE_URL.replace(/\/$/, '') + '/assets/brand/jlr-full.webp';
  const heroUrl = () => ((S.draft.socials || []).find(s => s.label === HERO_KEY) || {}).url || '';
  function setHero(u) { S.draft.socials = (S.draft.socials || []).filter(s => s.label !== HERO_KEY); if (u) S.draft.socials.push({label: HERO_KEY, url: u}); renderHero(); changed(); }
  function renderHero() { const u = heroUrl(); $('#heroPv').src = u || HERO_DEF();
    $('#heroNote').textContent = u ? 'Using your picture: ' + u.split('/').pop() : 'Using the original JET LIFE RADIO logo.'; $('#heroReset').disabled = !u; }
  async function shrink(f, max) {   // re-encode on the phone: iPhone HEIC/huge photos become a JPEG (PNG stays PNG for see-through logos)
    max = max || 1600;
    const url = URL.createObjectURL(f);
    try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, max / im.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const png = /png|webp/.test(f.type);
      const name = max <= 512 ? (png ? 'player.png' : 'player.jpg') : (png ? 'deck.png' : 'deck.jpg');
      const b = await new Promise(ok => c.toBlob(ok, png ? 'image/png' : 'image/jpeg', 0.9)); return b ? new File([b], name, {type: b.type}) : f;
    } catch (e) { return f; } finally { URL.revokeObjectURL(url); } }
  $('#heroPick').onclick = () => $('#heroFile').click();
  $('#heroFile').onchange = async () => { const f0 = $('#heroFile').files[0]; if (!f0) return; toast('Uploading…'); $('#heroPick').disabled = true;
    try { const f = await shrink(f0), fd = new FormData(); fd.append('file', f); const r = await api('/api/site/asset', {method: 'POST', body: fd});
      if (!/png|jpg|webp/.test(r.kind)) throw new Error('Pick a picture (JPG, PNG or WebP)'); setHero(r.url); toast('Picture ready — tap SAVE & PUBLISH'); }
    catch (e) { toast(e.message, true); } $('#heroPick').disabled = false; $('#heroFile').value = ''; };
  $('#heroReset').onclick = () => { setHero(''); toast('Original picture back — tap SAVE & PUBLISH'); };
  const PLAYER_KEY = '_player';
  const PLAYER_DEF_LOCK = () => SITE_URL.replace(/\/$/, '') + '/assets/icon-512.png?v=20261129';
  const PLAYER_DEF_MINI = () => SITE_URL.replace(/\/$/, '') + '/assets/mini-logo.png?v=20261129';
  const playerUrl = () => ((S.draft.socials || []).find(s => s.label === PLAYER_KEY) || {}).url || '';
  function setPlayer(u) { S.draft.socials = (S.draft.socials || []).filter(s => s.label !== PLAYER_KEY); if (u) S.draft.socials.push({label: PLAYER_KEY, url: u}); renderPlayer(); changed(); }
  function renderPlayer() { const u = playerUrl(); const lock = u || PLAYER_DEF_LOCK(), mini = u || PLAYER_DEF_MINI();
    $('#playerPvLock').src = lock; $('#playerPvMini').src = mini;
    $('#playerNote').textContent = u ? 'Using your picture: ' + u.split('/').pop() : 'Using the original JET LIFE mark on the lock screen and the mini player.';
    $('#playerReset').disabled = !u; }
  $('#playerPick').onclick = () => $('#playerFile').click();
  $('#playerFile').onchange = async () => { const f0 = $('#playerFile').files[0]; if (!f0) return; toast('Uploading…'); $('#playerPick').disabled = true;
    try { const f = await shrink(f0, 512), fd = new FormData(); fd.append('file', f); const r = await api('/api/site/asset', {method: 'POST', body: fd});
      if (!/png|jpg|webp/.test(r.kind)) throw new Error('Pick a picture (JPG, PNG or WebP)'); setPlayer(r.url); toast('Picture ready — tap SAVE & PUBLISH'); }
    catch (e) { toast(e.message, true); } $('#playerPick').disabled = false; $('#playerFile').value = ''; };
  $('#playerReset').onclick = () => { setPlayer(''); toast('Original Jet Life mark back — tap SAVE & PUBLISH'); };
  function fillForm() {
    renderBg(); renderQuickBg(); renderHero(); renderPlayer();
    const d = S.draft; $$('[data-k]').forEach(el => { const v = getK(d, el.dataset.k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? ''; });
    $$('#deckChecks input').forEach(c => c.checked = d.decks.enabled.includes(c.value));
    $$('[data-pi]').forEach(el => el.value = d.presets[+el.dataset.pi][el.dataset.pf]); renderSocialEd();
    $$('.scheme').forEach(b => b.classList.toggle('on', b.dataset.sc === d.theme.scheme));
  }
  let pvT = 0; function pushPreview() { clearTimeout(pvT); pvT = setTimeout(() => { try { $('#pv').contentWindow.postMessage({type: 'etb-preview', site: S.draft, device: S.bgTab ? S.bgDev : null}, new URL(SITE_URL).origin); } catch (e) {} }, 120); }
  function changed() { pushPreview(); $('#save').classList.add('dirty'); }
  $('.settings').addEventListener('input', e => { const el = e.target, d = S.draft;
    if (el.dataset.k) { setK(d, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value); if (el.dataset.k.startsWith('theme.')) { d.theme.scheme = 'custom'; $$('.scheme').forEach(b => b.classList.toggle('on', b.dataset.sc === 'custom')); } }
    else if (el.dataset.pi) d.presets[+el.dataset.pi][el.dataset.pf] = el.dataset.pf === 'label' ? el.value.toUpperCase() : el.value;
    else if (el.dataset.si) d.socials[+el.dataset.si][el.dataset.sf] = el.value;
    else if (el.closest('#deckChecks')) d.decks.enabled = $$('#deckChecks input').filter(c => c.checked).map(c => c.value);
    changed(); });
  $('.settings').addEventListener('change', e => { if (e.target.closest('#deckChecks') || e.target.type === 'checkbox' || e.target.tagName === 'SELECT') $('.settings').dispatchEvent(new Event('input', {bubbles: true})) || 0; });
  $('#schemes').onclick = e => { const b = e.target.closest('[data-sc]'); if (!b || b.dataset.sc === 'custom') return; const v = SCHEMES[b.dataset.sc];
    S.draft.theme = {scheme: b.dataset.sc, accent: v[0], accent2: v[1], bg: v[2], vfd: {...v[3]}}; fillForm(); changed(); };
  $('#socialAdd').onclick = () => { S.draft.socials.push({label: '', url: ''}); renderSocialEd(); };
  $('#socialEd').onclick = e => { const b = e.target.closest('[data-sdel]'); if (b) { S.draft.socials.splice(+b.dataset.sdel, 1); renderSocialEd(); changed(); } };
  $$('[data-st]').forEach(b => b.onclick = () => { $$('[data-st]').forEach(x => x.classList.toggle('on', x === b)); $$('[data-st-view]').forEach(v => v.hidden = v.dataset.stView !== b.dataset.st);
    S.bgTab = b.dataset.st === 'bg'; bgPreviewShape(); pushPreview(); });
  $('#save').onclick = async () => { try { S.draft.socials = S.draft.socials.filter(s => s.label); await api('/api/site', {method: 'PUT', json: S.draft}); $('#save').classList.remove('dirty'); toast('Published — the homepage updates instantly'); loadSettings(); } catch (e) { toast(e.message, true); } };
  $('#undo').onclick = async () => { if (!await confirmSheet('UNDO', 'Restore the previous published version?', 'UNDO')) return; await api('/api/site/undo', {method: 'POST', json: {}}); toast('Restored'); loadSettings(); };
  $('#hist').onchange = async () => { const id = $('#hist').value; if (!id || !await confirmSheet('RESTORE VERSION', 'Publish this earlier version (newer ones are dropped)?', 'RESTORE')) return; await api('/api/site/undo?hid=' + id, {method: 'POST', json: {}}); loadSettings(); };
  $('#assetFile').onchange = async () => { const f = $('#assetFile').files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f);
    try { const r = await api('/api/site/asset', {method: 'POST', body: fd}); await navigator.clipboard?.writeText(r.url).catch(() => {}); toast('Uploaded — URL copied: ' + r.url); } catch (e) { toast(e.message, true); } };
  $('#totpSetup').onclick = async () => { const r = await api('/api/auth/totp/setup', {method: 'POST', json: {}}); $('#totpBox').hidden = false; $('#totpSecret').textContent = r.secret; $('#totpSecret').title = r.uri; };
  $('#totpEnable').onclick = async () => { try { await api('/api/auth/totp/enable', {method: 'POST', json: {code: $('#totpCode').value}}); toast('Authenticator enabled'); loadSettings(); } catch (e) { toast(e.message, true); } };
  $('#pkAdd').onclick = async () => { try { const {id, options} = await api('/api/auth/passkey/register/options', {method: 'POST', json: {}});
      options.challenge = unb64u(options.challenge); options.user.id = unb64u(options.user.id); (options.excludeCredentials || []).forEach(c => c.id = unb64u(c.id));
      const c = await navigator.credentials.create({publicKey: options}); const r = c.response;
      await api('/api/auth/passkey/register/verify', {method: 'POST', json: {id, name: /iPhone|Android/.test(navigator.userAgent) ? 'Phone' : 'Computer',
        credential: {id: c.id, rawId: b64u(c.rawId), type: c.type, response: {clientDataJSON: b64u(r.clientDataJSON), attestationObject: b64u(r.attestationObject), transports: r.getTransports ? r.getTransports() : []}}}});
      toast('Passkey added'); loadSettings(); } catch (e) { toast('Passkey: ' + e.message, true); } };
  $('#logout').onclick = async () => { await api('/api/auth/logout', {method: 'POST', json: {}}); location.reload(); };
  $('#menuUser').onclick = () => go('set2');

  requestAnimationFrame(drawHead); start();
})();
