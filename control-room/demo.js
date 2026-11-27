/* EXAMPLE DATA for the Listeners page — invented audience, clearly labelled in the UI */
function demoGeo() {
  const C = [['Los Angeles','US','United States','NA',34.1,-118.2,129],['San Antonio','US','United States','NA',29.4,-98.5,84],['Chicago','US','United States','NA',41.9,-87.6,71],
    ['Phoenix','US','United States','NA',33.4,-112.1,52],['Houston','US','United States','NA',29.8,-95.4,47],['Albuquerque','US','United States','NA',35.1,-106.6,38],
    ['San Diego','US','United States','NA',32.7,-117.2,36],['Denver','US','United States','NA',39.7,-105.0,29],['Dallas','US','United States','NA',32.8,-96.8,27],
    ['Fresno','US','United States','NA',36.7,-119.8,22],['Española','US','United States','NA',36.0,-106.1,14],['New York','US','United States','NA',40.7,-74.0,19],
    ['Miami','US','United States','NA',25.8,-80.2,9],['Seattle','US','United States','NA',47.6,-122.3,8],['Guadalajara','MX','Mexico','NA',20.7,-103.3,41],
    ['Monterrey','MX','Mexico','NA',25.7,-100.3,33],['Mexico City','MX','Mexico','NA',19.4,-99.1,37],['Tijuana','MX','Mexico','NA',32.5,-117.0,24],
    ['Toronto','CA','Canada','NA',43.7,-79.4,11],['Osaka','JP','Japan','AS',34.7,135.5,34],['Tokyo','JP','Japan','AS',35.7,139.7,29],['Nagoya','JP','Japan','AS',35.2,136.9,9],
    ['São Paulo','BR','Brazil','SA',-23.6,-46.6,21],['Rio de Janeiro','BR','Brazil','SA',-22.9,-43.2,7],['Buenos Aires','AR','Argentina','SA',-34.6,-58.4,6],
    ['London','GB','United Kingdom','EU',51.5,-0.1,15],['Berlin','DE','Germany','EU',52.5,13.4,9],['Amsterdam','NL','Netherlands','EU',52.4,4.9,8],
    ['Stockholm','SE','Sweden','EU',59.3,18.1,7],['Madrid','ES','Spain','EU',40.4,-3.7,6],['Sydney','AU','Australia','OC',-33.9,151.2,13],['Manila','PH','Philippines','AS',14.6,121.0,12],
    ['Bangkok','TH','Thailand','AS',13.8,100.5,6],['Auckland','NZ','New Zealand','OC',-36.8,174.8,5],['Johannesburg','ZA','South Africa','AF',-26.2,28.0,3]];
  const now = C.map(([city, country, country_name, continent, lat, lon, listeners]) => ({city, country, country_name, continent, lat, lon, listeners, avg_minutes:+(18 + (listeners * 7.3) % 40).toFixed(1)}));
  const agg = (key, f) => Object.values(now.reduce((a, p) => { const k = p[key]; a[k] = a[k] || f(p); a[k].sessions += Math.round(p.listeners * 2.6); return a; }, {})).sort((a, b) => b.sessions - a.sessions);
  const names = {NA:'North America', SA:'South America', EU:'Europe', AS:'Asia', OC:'Oceania', AF:'Africa'};
  return {now, listeners_now:now.reduce((a, p) => a + p.listeners, 0), top_countries:agg('country', p => ({country:p.country, country_name:p.country_name, sessions:0})),
    top_cities:now.map(p => ({city:p.city, country:p.country, sessions:Math.round(p.listeners * 2.6)})).sort((a, b) => b.sessions - a.sessions),
    regions:agg('continent', p => ({continent:p.continent, name:names[p.continent], sessions:0})),
    sessions_histogram:[['<1m',412],['1–5m',536],['5–15m',611],['15–30m',488],['30–60m',402],['1–2h',255],['2h+',118]].map(([bucket, n]) => ({bucket, n})),
    geo_enabled:true, attribution:'IP Geolocation by DB-IP (db-ip.com), CC BY 4.0', example_data:true};
}
/* Demo fixtures (only used with ?demo=1) — for previews/mockups without a server. */
const DEMO_EDITS = {}; let DEMO_MAC_LIVE = false;
let DEMO_SHOWS = null; let DEMO_VIDEOS = []; let DEMO_VID_N = 0;
function demo(path, opt = {}) {
  const now = Date.now() / 1000, H = 3600;
  const T = [
    ['Kamikaze Drive', 'Curren$y & Harry Fraud', 'music', 252, -9.8, 92], ['Colorblast', 'Curren$y & Harry Fraud', 'music', 228, -11.2, 88],
    ['Jet Life Theme', 'Jet Life Recordings', 'music', 261, -13.6, 96], ['Runway Lights', 'Curren$y', 'music', 216, -10.4, 101],
    ['Cabin Pressure', 'Curren$y & Harry Fraud', 'music', 238, -12.1, 84], ['Pilot Talk', 'Jet Life Recordings', 'music', 249, -14.9, 78],
    ['Andretti', 'Curren$y', 'music', 245, -10.9, 94], ['The Stoned Immaculate', 'Curren$y', 'music', 233, -9.1, 90],
    ['Station ID 04', 'Jet Life Radio', 'id', 9, -15.5, null], ['Promo – Weekend Jet Life', 'Jet Life Radio', 'promo', 30, -16.8, null],
    ['Jingle – Jet Life Sweeper', 'Jet Life Radio', 'jingle', 6, -13.0, null], ['Airhorn', 'Sound FX', 'sfx', 2, -12.0, null],
    ['Jet Life Apparel', 'Commercial', 'commercial', 30, -15.9, null], ['New Release Recap', 'News Desk', 'news', 95, -17.2, null],
    ['Interview – Curren$y', 'Jet Life Radio', 'interview', 412, -18.4, null], ['How Fly', 'Curren$y', 'music', 274, -11.7, 82]];
  const tracks = T.map((t, i) => ({id:i + 1, title:t[0], artist:t[1], type:t[2], duration:t[3], lufs:t[4], gain_db:-16 - t[4], bpm:t[5], plays:40 - i * 2, added_at:now - i * 86400 * 0.9}));
  const samples = Array.from({length:288}, (_, i) => { const t = now - 24 * H + i * 300; const k = i / 287; const hr = (16.5 + k * 24) % 24 - 16.5 + 24 * k * 0;
    const hrs = ((new Date(t * 1000).getUTCHours() - 6 + 24) % 24) + new Date(t * 1000).getUTCMinutes() / 60;
    const day = 180 + 420 * Math.exp(-((hrs - 8) ** 2) / 6) + 560 * Math.exp(-((hrs - 17.3) ** 2) / 4.5) + 300 * Math.exp(-((hrs - 12.5) ** 2) / 8) - 120 * Math.exp(-((hrs - 3.5) ** 2) / 5);
    return {ts:t, listeners:Math.max(60, Math.round(day + 25 * Math.sin(i * 1.3) + 15 * Math.sin(i * 0.37)))}; });
  const pk = samples.reduce((a, s, i) => s.listeners > samples[a].listeners ? i : a, 0); const f = 1173 / samples[pk].listeners; samples.forEach(s => s.listeners = Math.round(s.listeners * f));
  samples[samples.length - 1].listeners = 921;
  const p = path.split('?')[0];
  tracks.forEach(t => Object.assign(t, DEMO_EDITS[t.id] || {}));
  const libM = /^\/api\/library\/(\d+)$/.exec(p);
  if (libM && opt.method === 'PATCH') { const id = +libM[1], b = JSON.parse(opt.body || '{}'); DEMO_EDITS[id] = {...(DEMO_EDITS[id] || {}), ...b}; return Promise.resolve({...tracks.find(t => t.id === id), ...DEMO_EDITS[id]}); }
  if (p === '/api/library/bulk' && (opt.method === 'PUT' || opt.method === 'POST')) {
    const updates = (JSON.parse(opt.body || '{}').updates || []);
    updates.forEach(u => { DEMO_EDITS[u.id] = {...(DEMO_EDITS[u.id] || {}), ...u}; });
    return Promise.resolve({ok:true, updates: updates.length});
  }
  if (p === '/api/studio/cmd') { const b = JSON.parse(opt.body || '{}'); DEMO_MAC_LIVE = b.cmd === 'golive.start' ? true : b.cmd === 'golive.stop' ? false : DEMO_MAC_LIVE; return Promise.resolve({ok:true, detail:DEMO_MAC_LIVE ? 'going live' : 'live ended - AutoDJ resumes'}); }
  if (p === '/api/remote/state') return Promise.resolve({studio:{connected:true, status:{live:{on:DEMO_MAC_LIVE, state:DEMO_MAC_LIVE ? 'on air' : 'ready'}, decks:{}}}});
  function bootShows() {
    if (DEMO_SHOWS) return DEMO_SHOWS;
    const sh = [['Overnight Flight', 'mon,tue,wed,thu,fri,sat,sun', 0, 360, '#3A3A3A', 'AutoDJ', 'Standard Rotation', 1],
      ['Morning Departure', 'mon,tue,wed,thu,fri', 360, 600, '#C9A24A', 'AutoDJ', 'Standard Rotation', 1],
      ['Cabin Pressure', 'mon,tue,wed,thu,fri', 600, 960, '#8A8A8A', 'DJ E.T.', 'Standard Rotation', 1],
      ['Andretti Afternoon', 'mon,tue,wed,thu,fri', 960, 1140, '#C9A24A', 'AutoDJ', 'Afternoon Drive', 2],
      ['Pilot Talk', 'mon,tue,wed,thu,fri', 1140, 1320, '#B8B8B8', 'AutoDJ', 'Standard Rotation', 1],
      ['After Hours', 'mon,tue,wed,thu,fri,sat,sun', 1320, 1440, '#2A2A2A', 'AutoDJ', 'Standard Rotation', 1],
      ['Weekend Jet Life', 'sat,sun', 600, 1320, '#C9A24A', 'Guest DJs', 'Afternoon Drive', 2]]
      .map(([name, days, start_min, end_min, color, host, playblock, playblock_id], i) => ({id:i + 1, name, days, start_min, end_min, color, host, playblock, playblock_id, description:null}));
    DEMO_SHOWS = sh; return sh;
  }
  const tm = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
  const applyShow = (sh, b) => { for (const k of ['name','host','description','color','playblock_id']) if (k in b) sh[k] = b[k];
    if (b.days) sh.days = Array.isArray(b.days) ? b.days.join(',') : b.days; if (b.start) sh.start_min = tm(b.start); if (b.end) sh.end_min = tm(b.end); return sh; };
  if (p === '/api/shows' && opt.method === 'POST') { const b = JSON.parse(opt.body || '{}'); const sh = {id: Math.max(0, ...bootShows().map(s => s.id)) + 1}; bootShows().push(applyShow(sh, b)); return Promise.resolve(sh); }
  const sm = /^\/api\/shows\/(\d+)$/.exec(p);
  if (sm && opt.method === 'PATCH') { const id = +sm[1], b = JSON.parse(opt.body || '{}'); const sh = bootShows().find(s => s.id === id); applyShow(sh, b); return Promise.resolve(sh); }
  if (sm && opt.method === 'DELETE') { DEMO_SHOWS = bootShows().filter(s => s.id !== +sm[1]); return Promise.resolve({ok:true}); }
  if (p === '/api/videos' && (!opt.method || opt.method === 'GET')) return Promise.resolve({videos: DEMO_VIDEOS, usage:{used_bytes:0, quota_bytes:20e9, disk_free_bytes:40e9}});
  if (p.startsWith('/api/videos') && opt.method === 'POST') { DEMO_VID_N++; const v = {id:DEMO_VID_N, title:'Demo clip', status:'ready', enabled:true, duration:12, width:1280, height:720, size:1000, src:'', poster:''}; DEMO_VIDEOS.push(v); return Promise.resolve(v); }
  const vm = /^\/api\/videos\/(\d+)$/.exec(p);
  if (vm && opt.method === 'PATCH') { const id=+vm[1], b=JSON.parse(opt.body||'{}'); const v=DEMO_VIDEOS.find(x=>x.id===id); Object.assign(v, b); return Promise.resolve(v); }
  if (vm && opt.method === 'DELETE') { DEMO_VIDEOS = DEMO_VIDEOS.filter(x => x.id !== +vm[1]); return Promise.resolve({ok:true}); }
  if (p === '/api/videos/order' && opt.method === 'PUT') { const order = JSON.parse(opt.body||'{}').order||[]; DEMO_VIDEOS.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)); return Promise.resolve({ok:true}); }
  const R = {
    '/api/nowplaying': {station:'Jet Life Radio', on_air:true, mode:'normal', source:'live', live:true, now:{title:tracks[0].title, artist:tracks[0].artist, type:'music', duration:252, elapsed:37}, listeners:921, peak_today:1173, peak_all_time:2406, show:'Andretti Afternoon',
      streams:{mp3:'https://stream.jetliferadio.com/stream', aac:'https://stream.jetliferadio.com/stream.aac'}},
    '/api/health': {ok:true, icecast:true, liquidsoap:true, mode:'normal', live_connected:true, listeners:921, peak_today:1173, load:[0.06, 0.05, 0.04], time:now,
      mounts:{stream:{listeners:744, bitrate:128}, 'stream.aac':{listeners:177, bitrate:96}}},
    '/api/library/tree': {total:4812, media_types:[['music', 'Music', 4391], ['sfx', 'Sound FX', 96], ['jingle', 'Jingle', 64], ['promo', 'Promo', 38], ['id', 'Station ID', 24], ['news', 'News', 112], ['commercial', 'Commercial', 41], ['interview', 'Interview', 46]].map(([type, label, count]) => ({type, label, count})),
      recent:{1:12, 7:64, 30:211}, playlists:[{id:1, name:'Sunday Classics', n:120}, {id:2, name:'Slow Jams After Dark', n:86}, {id:3, name:'Car Show Bangers', n:64}, {id:4, name:'Request Favorites', n:150}],
      storage:{used_bytes:61.4e9, quota_bytes:150e9}},
    '/api/library': tracks,
    '/api/queue': [[5, 'manual'], [9, 'event:Top-of-hour Station ID'], [3, 'request'], [10, 'show:Afternoon Drive'], [4, 'manual'], [7, 'request']].map(([id, src], i) => ({id:i + 1, track_id:id, title:tracks[id - 1].title, artist:tracks[id - 1].artist, type:tracks[id - 1].type, duration:tracks[id - 1].duration, source:src})),
    '/api/history': [{ts:now - 37, kind:'track', title:tracks[0].title, artist:tracks[0].artist, duration:252, listeners:921},
      {ts:now - 60, kind:'live', title:'Live DJ connected', listeners:918}, {ts:now - 289, kind:'track', title:'Andretti', artist:'Curren$y', duration:245, listeners:904},
      {ts:now - 298, kind:'track', title:'Station ID 02', artist:'Jet Life Radio', duration:9, listeners:897}, {ts:now - 547, kind:'track', title:'Pilot Talk', artist:'Jet Life Recordings', duration:249, listeners:880},
      {ts:now - 1590, kind:'kill', title:'RESTORE: normal operation', listeners:850}, {ts:now - 1602, kind:'kill', title:'KILL (safe): live + mic cut, AutoDJ on air', listeners:851},
      {ts:now - 1820, kind:'track', title:'How Fly', artist:'Curren$y', duration:258, listeners:861}, {ts:now - 2080, kind:'track', title:'Runway Lights', artist:'Curren$y', duration:216, listeners:842},
      {ts:now - 2310, kind:'track', title:'Cabin Pressure', artist:'Curren$y & Harry Fraud', duration:238, listeners:830}],
    '/api/schedule': (() => { const sh = bootShows();
      const d = new Date(new Date().toLocaleString('en-US', {timeZone:'America/Chicago'})); const m = d.getHours() * 60 + d.getMinutes(); const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
      return {shows:sh, current:sh.find(s => s.days.includes(wd) && s.start_min <= m && m < s.end_min), tz:'America/Chicago'}; })(),
    '/api/listeners': {current:921, peak_today:1173, peak_all_time:2406, samples},
    '/api/listeners/geo': demoGeo(),
    '/api/audit': [{ts:now - 1590, actor:'dashboard', action:'kill:restore', detail:''}, {ts:now - 1602, actor:'mac-studio', action:'kill:safe', detail:'mic feedback'}],
    '/api/playblocks': [{id:1, name:'Standard Rotation', slots:[{type:'music'}, {type:'music'}, {type:'id'}, {type:'music'}, {type:'promo'}]}, {id:2, name:'Afternoon Drive', slots:[{type:'music'}, {type:'jingle'}, {type:'music'}, {type:'id'}, {type:'music'}, {type:'commercial'}]}, {id:3, name:'Request Hour', slots:[{type:'music'}, {type:'music'}, {type:'jingle'}]}],
    '/api/rules': {artist_min:60, title_min:180, album_min:30, type_exempt:['id', 'jingle', 'sfx', 'promo', 'commercial']},
    '/api/events': [{name:'Top-of-hour Station ID', kind:'hourly', minute:0, type:'id', enabled:1}, {name:'Spot break :30', kind:'hourly', minute:30, type:'commercial', enabled:1}],
    '/api/kill': {mode:'safe', live_connected:true},
    '/api/ops/health': {buffer:{level:'safe', burst_bytes:131072, burst_seconds:8.2}, encoder_kbps:{stream:128.4, 'stream.aac':96.1}, log:{catchup:0, icecast_errors:0}, listeners:921,
      system:{load:[0.21, 0.18, 0.12], cpus:4, mem:{used_mb:1840, total_mb:24032}}, liquidsoap:{uptime:310422, forced_safety:false}},
  };
  return Promise.resolve(R[p] ?? {});
}
