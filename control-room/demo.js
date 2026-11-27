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
function demo(path) {
  const now = Date.now() / 1000, H = 3600;
  const T = [
    ['Candy Paint Sundays', 'Slow & Low Crew', 'music', 252, -9.8, 92], ['Three-Wheel Motion', 'Hydraulic Soul', 'music', 228, -11.2, 88],
    ['Whittier Boulevard Glide', 'Duke Esquire', 'music', 261, -13.6, 96], ['Hop & Bounce', 'La Reina Azul', 'music', 216, -10.4, 101],
    ['Chrome Spokes', 'Westside Velvet', 'music', 238, -12.1, 84], ['Laid Back Lane', 'Velvet Tone', 'music', 249, -14.9, 78],
    ['Midnight Hop', 'Hydraulic Soul', 'music', 245, -10.9, 94], ['Low & Slow Anthem', 'Slow & Low Crew', 'music', 233, -9.1, 90],
    ['Station ID 04', 'Lowride Life Radio', 'id', 9, -15.5, null], ['Promo – Sunday Car Show', 'Lowride Life Radio', 'promo', 30, -16.8, null],
    ['Jingle – E.T. Sweeper', 'Lowride Life Radio', 'jingle', 6, -13.0, null], ['Airhorn', 'Sound FX', 'sfx', 2, -12.0, null],
    ['Sunday Cruise Detail Shop', 'Commercial', 'commercial', 30, -15.9, null], ['Cruise Night Recap', 'News Desk', 'news', 95, -17.2, null],
    ['Interview – Chapter President', 'Lowride Life Radio', 'interview', 412, -18.4, null], ['Velvet Night', 'Duke Esquire', 'music', 274, -11.7, 82]];
  const tracks = T.map((t, i) => ({id:i + 1, title:t[0], artist:t[1], type:t[2], duration:t[3], lufs:t[4], gain_db:-16 - t[4], bpm:t[5], plays:40 - i * 2, added_at:now - i * 86400 * 0.9}));
  const samples = Array.from({length:288}, (_, i) => { const t = now - 24 * H + i * 300; const k = i / 287; const hr = (16.5 + k * 24) % 24 - 16.5 + 24 * k * 0;
    const hrs = ((new Date(t * 1000).getUTCHours() - 6 + 24) % 24) + new Date(t * 1000).getUTCMinutes() / 60;
    const day = 180 + 420 * Math.exp(-((hrs - 8) ** 2) / 6) + 560 * Math.exp(-((hrs - 17.3) ** 2) / 4.5) + 300 * Math.exp(-((hrs - 12.5) ** 2) / 8) - 120 * Math.exp(-((hrs - 3.5) ** 2) / 5);
    return {ts:t, listeners:Math.max(60, Math.round(day + 25 * Math.sin(i * 1.3) + 15 * Math.sin(i * 0.37)))}; });
  const pk = samples.reduce((a, s, i) => s.listeners > samples[a].listeners ? i : a, 0); const f = 1173 / samples[pk].listeners; samples.forEach(s => s.listeners = Math.round(s.listeners * f));
  samples[samples.length - 1].listeners = 921;
  const p = path.split('?')[0];
  const R = {
    '/api/nowplaying': {station:'Lowride Life Radio', on_air:true, mode:'normal', source:'live', live:true, now:{title:'Candy Paint Sundays', artist:'Slow & Low Crew', type:'music', duration:252, elapsed:37}, listeners:921, peak_today:1173, peak_all_time:2406, show:'Afternoon Drive',
      streams:{mp3:'https://stream.lowrideliferadio.com/stream', aac:'https://stream.lowrideliferadio.com/stream.aac', hls:'https://stream.lowrideliferadio.com/hls/live.m3u8'}},
    '/api/health': {ok:true, icecast:true, liquidsoap:true, mode:'normal', live_connected:true, listeners:921, peak_today:1173, load:[0.06, 0.05, 0.04], time:now,
      mounts:{stream:{listeners:744, bitrate:128}, 'stream.aac':{listeners:177, bitrate:96}}},
    '/api/library/tree': {total:4812, media_types:[['music', 'Music', 4391], ['sfx', 'Sound FX', 96], ['jingle', 'Jingle', 64], ['promo', 'Promo', 38], ['id', 'Station ID', 24], ['news', 'News', 112], ['commercial', 'Commercial', 41], ['interview', 'Interview', 46]].map(([type, label, count]) => ({type, label, count})),
      recent:{1:12, 7:64, 30:211}, playlists:[{id:1, name:'Sunday Classics', n:120}, {id:2, name:'Slow Jams After Dark', n:86}, {id:3, name:'Car Show Bangers', n:64}, {id:4, name:'Request Favorites', n:150}],
      storage:{used_bytes:61.4e9, quota_bytes:150e9}},
    '/api/library': tracks,
    '/api/queue': [[5, 'manual'], [9, 'event:Top-of-hour Station ID'], [3, 'request'], [10, 'show:Afternoon Drive'], [4, 'manual'], [7, 'request']].map(([id, src], i) => ({id:i + 1, track_id:id, title:tracks[id - 1].title, artist:tracks[id - 1].artist, type:tracks[id - 1].type, duration:tracks[id - 1].duration, source:src})),
    '/api/history': [{ts:now - 37, kind:'track', title:'Candy Paint Sundays', artist:'Slow & Low Crew', duration:252, listeners:921},
      {ts:now - 60, kind:'live', title:'Live DJ connected', listeners:918}, {ts:now - 289, kind:'track', title:'Midnight Hop', artist:'Hydraulic Soul', duration:245, listeners:904},
      {ts:now - 298, kind:'track', title:'Station ID 02', artist:'Lowride Life Radio', duration:9, listeners:897}, {ts:now - 547, kind:'track', title:'Laid Back Lane', artist:'Velvet Tone', duration:249, listeners:880},
      {ts:now - 1590, kind:'kill', title:'RESTORE: normal operation', listeners:850}, {ts:now - 1602, kind:'kill', title:'KILL (safe): live + mic cut, AutoDJ on air', listeners:851},
      {ts:now - 1820, kind:'track', title:'Chrome & Candy', artist:'Duke Esquire', duration:258, listeners:861}, {ts:now - 2080, kind:'track', title:'Hop & Bounce', artist:'La Reina Azul', duration:216, listeners:842},
      {ts:now - 2310, kind:'track', title:'Chrome Spokes', artist:'Westside Velvet', duration:238, listeners:830}],
    '/api/schedule': (() => { const sh = [['Overnight Lowride', 'mon,tue,wed,thu,fri,sat,sun', 0, 360, '#3A3F55', 'AutoDJ', 'Standard Rotation'], ['Morning Cruise', 'mon,tue,wed,thu,fri', 360, 600, '#3A8DFF', 'AutoDJ', 'Standard Rotation'],
      ['Midday Oldies', 'mon,tue,wed,thu,fri', 600, 900, '#7A5CFF', 'AutoDJ', 'Oldies Block'], ['Afternoon Drive', 'mon,tue,wed,thu,fri', 900, 1140, '#CCA847', 'DJ E.T.', 'Afternoon Drive'],
      ['Daily Request Show', 'mon,tue,wed,thu,fri,sat,sun', 1140, 1260, '#EC50A3', 'DJ E.T.', 'Request Hour'], ['Late Night Slow Jams', 'mon,tue,wed,thu,fri,sat,sun', 1260, 1440, '#2D8C6A', 'AutoDJ', 'Slow Jams'],
      ['Saturday Hop Shop', 'sat', 360, 1140, '#ED7334', 'Guest DJs', 'Car Show Bangers'], ['Sunday Car Show Live', 'sun', 360, 1140, '#E0281D', 'DJ E.T. on location', 'Sunday Classics']]
      .map(([name, days, start_min, end_min, color, host, playblock], i) => ({id:i + 1, name, days, start_min, end_min, color, host, playblock}));
      const d = new Date(new Date().toLocaleString('en-US', {timeZone:'America/Chicago'})); const m = d.getHours() * 60 + d.getMinutes(); const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
      return {shows:sh, current:sh.find(s => s.days.includes(wd) && s.start_min <= m && m < s.end_min), tz:'America/Chicago'}; })(),
    '/api/listeners': {current:921, peak_today:1173, peak_all_time:2406, samples},
    '/api/listeners/geo': demoGeo(),
    '/api/audit': [{ts:now - 1590, actor:'dashboard', action:'kill:restore', detail:''}, {ts:now - 1602, actor:'mac-studio', action:'kill:safe', detail:'mic feedback'}],
    '/api/playblocks': [{name:'Standard Rotation', slots:[{type:'music'}, {type:'music'}, {type:'id'}, {type:'music'}, {type:'promo'}]}, {name:'Afternoon Drive', slots:[{type:'music'}, {type:'jingle'}, {type:'music'}, {type:'id'}, {type:'music'}, {type:'commercial'}]}, {name:'Request Hour', slots:[{type:'music'}, {type:'music'}, {type:'jingle'}]}],
    '/api/rules': {artist_min:60, title_min:180, album_min:30, type_exempt:['id', 'jingle', 'sfx', 'promo', 'commercial']},
    '/api/events': [{name:'Top-of-hour Station ID', kind:'hourly', minute:0, type:'id', enabled:1}, {name:'Spot break :30', kind:'hourly', minute:30, type:'commercial', enabled:1}],
    '/api/kill': {mode:'safe', live_connected:true},
    '/api/ops/health': {buffer:{level:'safe', burst_bytes:131072, burst_seconds:8.2}, encoder_kbps:{stream:128.4, 'stream.aac':96.1}, log:{catchup:0, icecast_errors:0}, listeners:921,
      system:{load:[0.21, 0.18, 0.12], cpus:4, mem:{used_mb:1840, total_mb:24032}}, liquidsoap:{uptime:310422, forced_safety:false}},
  };
  return Promise.resolve(R[p] ?? {});
}
