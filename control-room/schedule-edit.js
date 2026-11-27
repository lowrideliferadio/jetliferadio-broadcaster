/* SCHEDULE EDITOR — add / edit / delete / reorder shows. Uses the station's existing endpoints:
   GET /api/schedule · POST /api/shows · PATCH /api/shows/:id · DELETE /api/shows/:id · GET /api/playblocks.
   jetliferadio.com reads GET /api/schedule live, so saved changes show on the public site right away. */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const D = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], DL = {mon:'Mon', tue:'Tue', wed:'Wed', thu:'Thu', fri:'Fri', sat:'Sat', sun:'Sun'};
  const COLORS = ['#3A8DFF', '#7A5CFF', '#CCA847', '#EC50A3', '#2D8C6A', '#ED7334', '#E0281D', '#3A3F55', '#18A8D8', '#22C55E'];
  const api = (p, o) => window.ETB_API(p, o);
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const pretty = m => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${(h % 12) || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
  const say = t => (window.toastCR ? window.toastCR(t) : alert(t));
  let SHOWS = [], PBS = [];

  async function load() { const s = await api('/api/schedule'); SHOWS = s.shows || []; try { PBS = await api('/api/playblocks'); } catch (e) { PBS = []; } render(); return s; }
  function days(s) { return Array.isArray(s.days) ? s.days : String(s.days || '').split(',').filter(Boolean); }
  function dayTxt(s) { const d = days(s); return d.length === 7 ? 'Daily' : d.join(',') === 'mon,tue,wed,thu,fri' ? 'Weekdays' : d.join(',') === 'sat,sun' ? 'Weekends' : d.map(x => DL[x]).join(' · '); }
  function sorted() { return [...SHOWS].sort((a, b) => a.start_min - b.start_min || days(b).length - days(a).length); }
  function render() {
    const el = $('#schedList'); if (!el) return;
    el.innerHTML = `<tr><th></th><th>Show / segment</th><th>Host</th><th>Days</th><th>Time (Chicago)</th><th>Playblock</th><th>Description</th><th></th></tr>` +
      sorted().map((s, i, arr) => `<tr data-sid="${s.id}"><td><i class="sw" style="background:${esc(s.color || '#2F6BFF')}"></i></td><td class="ttl">${esc(s.name)}</td><td>${esc(s.host || '')}</td>
        <td class="sub2">${dayTxt(s)}</td><td class="num">${pretty(s.start_min)} – ${pretty(s.end_min)}</td><td class="sub2">${esc(s.playblock || '')}</td><td class="sub2 desc">${esc(s.description || '')}</td>
        <td class="acts"><button class="cap" data-a="up" ${i ? '' : 'disabled'} title="Move earlier (swap time slots)">▲</button><button class="cap" data-a="down" ${i < arr.length - 1 ? '' : 'disabled'} title="Move later (swap time slots)">▼</button>
          <button class="cap amber lit" data-a="edit">✎ Edit</button><button class="cap red" data-a="del">🗑</button></td></tr>`).join('') ||
      `<tr><td colspan="8" class="sub2" style="padding:14px">No shows yet — press “＋ New show”.</td></tr>`;
  }
  function editor(s) {
    const isNew = !s; s = s || {name:'', host:'', days:D.join(','), start_min:18 * 60, end_min:20 * 60, color:COLORS[SHOWS.length % COLORS.length], description:'', playblock_id:null};
    const d = days(s), m = $('#schedModal'); m.hidden = false;
    m.innerHTML = `<form class="plate box tag-card sched-card"><h2>${isNew ? 'New show' : 'Edit show'}</h2>
      <p class="sub2">Everything here is what listeners see on jetliferadio.com’s schedule.</p>
      <label class="silk">Show / segment name<input class="input" name="name" maxlength="80" required value="${esc(s.name)}"></label>
      <label class="silk">Host / DJ<input class="input" name="host" maxlength="80" value="${esc(s.host || '')}" placeholder="DJ E.T. · AutoDJ · Guest"></label>
      <div class="silk" style="margin-top:12px">Days</div><div class="sched-days">${D.map(x => `<label class="cap ${d.includes(x) ? 'lit' : ''}"><input type="checkbox" name="d" value="${x}" ${d.includes(x) ? 'checked' : ''} hidden>${DL[x]}</label>`).join('')}
        <span style="width:8px"></span><button type="button" class="cap" data-q="mon,tue,wed,thu,fri">Weekdays</button><button type="button" class="cap" data-q="sat,sun">Weekends</button><button type="button" class="cap" data-q="${D.join(',')}">Daily</button></div>
      <div class="sched-times"><label class="silk">Starts<input class="input" type="time" name="start" step="300" value="${hm(s.start_min)}" required></label>
        <label class="silk">Ends<input class="input" type="time" name="end" step="300" value="${hm(s.end_min % 1440)}" required></label><span class="sub2" id="schedDur"></span></div>
      <label class="silk">Description<textarea class="input" name="description" rows="3" maxlength="400" placeholder="What’s the show about?">${esc(s.description || '')}</textarea></label>
      <label class="silk">Music (playblock)<select class="input" name="playblock_id"><option value="">— Station default —</option>${PBS.filter(p => p.id != null).map(p => `<option value="${p.id}" ${p.id === s.playblock_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <div class="silk" style="margin-top:12px">Colour</div><div class="sched-colors">${COLORS.map(c => `<button type="button" class="sw ${c.toLowerCase() === String(s.color).toLowerCase() ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}<input type="color" name="color" value="${esc(s.color || '#2F6BFF')}"></div>
      <div class="tag-actions"><button class="cap green lit" type="submit">${isNew ? 'Add show' : 'Save show'}</button><button type="button" class="cap" data-x>Cancel</button><span class="sub2" id="schedErr" role="alert"></span></div></form>`;
    const f = m.querySelector('form');
    const dur = () => { let a = toMin(f.start.value), b = toMin(f.end.value); if (b <= a) b += 1440; $('#schedDur').textContent = `${((b - a) / 60).toFixed(1).replace('.0', '')} h${toMin(f.end.value) <= a ? ' · runs past midnight' : ''}`; };
    f.start.oninput = f.end.oninput = dur; dur();
    f.querySelectorAll('.sched-days label').forEach(l => l.onclick = e => { e.preventDefault(); const c = l.querySelector('input'); c.checked = !c.checked; l.classList.toggle('lit', c.checked); });
    f.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q.split(','); f.querySelectorAll('.sched-days label').forEach(l => { const c = l.querySelector('input'); c.checked = q.includes(c.value); l.classList.toggle('lit', c.checked); }); });
    f.querySelectorAll('.sw[data-c]').forEach(b => b.onclick = () => { f.color.value = b.dataset.c; f.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); });
    m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) m.hidden = true; };
    f.onsubmit = async e => { e.preventDefault(); const err = $('#schedErr'); err.textContent = '';
      const dd = [...f.querySelectorAll('input[name=d]:checked')].map(c => c.value); if (!dd.length) return err.textContent = 'Pick at least one day.';
      const a = toMin(f.start.value), b = toMin(f.end.value); if (a === b) return err.textContent = 'Start and end can’t be the same.';
      const body = {name:f.name.value.trim(), host:f.host.value.trim() || null, days:dd, start:f.start.value, end:b === 0 ? '24:00' : f.end.value,
        description:f.description.value.trim() || null, color:f.color.value, playblock_id:f.playblock_id.value ? +f.playblock_id.value : null};
      if (!body.name) return err.textContent = 'Give the show a name.';
      const clash = SHOWS.filter(x => x.id !== s.id && days(x).some(z => dd.includes(z)) && a < (x.end_min || 1440) && (b || 1440) > x.start_min);
      if (clash.length && !confirm(`This overlaps ${clash.map(x => x.name).join(', ')}. Save anyway?`)) return;
      try { if (isNew) await api('/api/shows', {method:'POST', body:JSON.stringify(body)}); else await api('/api/shows/' + s.id, {method:'PATCH', body:JSON.stringify(body)});
        m.hidden = true; say(isNew ? 'Show added — live on the public schedule' : 'Show saved — live on the public schedule'); await refresh(); }
      catch (x) { err.textContent = 'Not saved: ' + (x.message || x).slice(0, 200); } };
  }
  async function refresh() { await load(); if (typeof window.loadCal === 'function') window.loadCal().catch(() => {}); }
  async function swap(a, b) {   // reorder = trade time slots (a is the earlier show). b moves to a's start; a follows right after b. Lengths are kept.
    if (!days(a).some(d => days(b).includes(d))) throw new Error(`${a.name} and ${b.name} are on different days — change the time with ✎ Edit instead`);
    const la = a.end_min - a.start_min, lb = b.end_min - b.start_min, t = x => x >= 1440 ? '24:00' : hm(x);
    await api('/api/shows/' + b.id, {method:'PATCH', body:JSON.stringify({start:t(a.start_min), end:t(a.start_min + lb), days:days(b)})});
    await api('/api/shows/' + a.id, {method:'PATCH', body:JSON.stringify({start:t(a.start_min + lb), end:t(a.start_min + lb + la), days:days(a)})});
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('#schedList [data-a]'); if (!b) return; const id = +b.closest('tr').dataset.sid; const s = SHOWS.find(x => x.id === id); const arr = sorted(), i = arr.indexOf(s);
    try {
      if (b.dataset.a === 'edit') return editor(s);
      if (b.dataset.a === 'del') { if (!confirm(`Delete “${s.name}” from the schedule? It disappears from the public site too.`)) return; await api('/api/shows/' + id, {method:'DELETE'}); say('Show deleted'); return refresh(); }
      const o = arr[b.dataset.a === 'up' ? i - 1 : i + 1]; if (!o) return; await swap(b.dataset.a === 'up' ? o : s, b.dataset.a === 'up' ? s : o); say('Time slots swapped'); refresh();
    } catch (x) { say('Not saved: ' + (x.message || x)); }
  });
  document.addEventListener('click', e => { const sh = e.target.closest('#cal .show[data-sid]'); if (sh) { const s = SHOWS.find(x => x.id === +sh.dataset.sid); if (s) editor(s); } });
  $('#newShow') && ($('#newShow').onclick = async () => { if (!PBS.length && !SHOWS.length) await load().catch(() => {}); editor(null); });
  // load the list whenever the Schedule page opens
  const obs = new MutationObserver(() => { if ($('#p-schedule')?.classList.contains('on')) load().catch(() => {}); });
  $('#p-schedule') && obs.observe($('#p-schedule'), {attributes:true, attributeFilter:['class']});
  window.SCHED = {load, editor, get SHOWS() { return SHOWS; }};
})();
