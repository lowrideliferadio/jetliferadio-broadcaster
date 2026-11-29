/* ON AIR STUDIO — GO LIVE + Voice FX (voice changer) + Sound FX pads, all mixed in the browser with Web Audio.
   Air bus  = what goes out when live from this browser (music bed + mic + drops) → MediaRecorder → /ws/live-source relay.
   Monitor  = your speakers/headphones (music, drops, and the mic only when its CUE is lit). */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const DEMO = new URLSearchParams(location.search).has('demo');
  const dB = v => Math.pow(10, v / 20);
  const LS = k => { try { return JSON.parse(localStorage.getItem('oa.' + k)); } catch (e) { return null; } };
  const SS = (k, v) => localStorage.setItem('oa.' + k, JSON.stringify(v));
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const toast = t => (window.toastCR ? window.toastCR(t) : console.log(t));

  /* ---------- state ---------- */
  const S = Object.assign({src: 'browser', musicVol: 0.8, micVol: 0.85, sfxVol: 0.8, auto: true, duckDb: -14, micAir: true, micCue: false, sfxAir: true, sfxCue: true,
    lock: false, voiceFx: true, micSilence: false, preset: 'normal', pitch: 0, micEq: [0, 0, 0], sfxEq: [0, 0, 0], page: 0, nsup: true}, LS('state') || {});
  S.micOpen = false; S.mode = 'idle'; S.page = S.page || 0;
  const save = () => { const {micOpen, mode, ...k} = S; SS('state', k); };
  let A = null;                         // audio graph, built on first tap (browsers need a gesture)

  /* ---------- voice changer presets ---------- */
  const PRESETS = {
    normal:   {n: 'Normal',    st: 0,   ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 70,  lp: 18000, drive: 0,   echo: 0,   echoT: .28},
    deep:     {n: 'Deep',      st: -5,  ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 50,  lp: 9000,  drive: .15, echo: 0,   echoT: .28, low: 5},
    demon:    {n: 'Demon',     st: -10, ring: .25, ringHz: 30,  fl: .2,  flHz: .3,  hp: 40,  lp: 7000,  drive: .5,  echo: .18, echoT: .09, low: 8},
    chipmunk: {n: 'Chipmunk',  st: 8,   ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 150, lp: 16000, drive: 0,   echo: 0,   echoT: .28},
    robot:    {n: 'Robot',     st: 0,   ring: .9,  ringHz: 55,  fl: .5,  flHz: 0,   hp: 120, lp: 8000,  drive: .35, echo: .12, echoT: .045},
    alien:    {n: 'Alien',     st: 4,   ring: .55, ringHz: 420, fl: .6,  flHz: 2.4, hp: 180, lp: 12000, drive: .1,  echo: .22, echoT: .16},
    radio:    {n: 'Radio',     st: 0,   ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 320, lp: 4200,  drive: .45, echo: 0,   echoT: .28, mid: 5},
    phone:    {n: 'Phone',     st: 0,   ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 480, lp: 3300,  drive: .25, echo: 0,   echoT: .28, mid: 7},
    echo:     {n: 'Echo',      st: 0,   ring: 0,   ringHz: 0,   fl: 0,   flHz: 0,   hp: 80,  lp: 16000, drive: 0,   echo: .55, echoT: .32},
    stadium:  {n: 'Stadium',   st: 0,   ring: 0,   ringHz: 0,   fl: .15, flHz: .2,  hp: 90,  lp: 12000, drive: .05, echo: .45, echoT: .11},
  };

  /* ---------- pitch shifter (AudioWorklet, two crossfaded delay taps) ---------- */
  const WORKLET = `class OAPitch extends AudioWorkletProcessor{static get parameterDescriptors(){return[{name:'ratio',defaultValue:1,minValue:.25,maxValue:4}]}
  constructor(){super();this.N=Math.round(sampleRate*.05);this.L=this.N*2+16;this.b=[new Float32Array(this.L),new Float32Array(this.L)];this.w=0;this.ph=0}
  rd(c,d){let p=this.w-d;while(p<0)p+=this.L;const i=Math.floor(p),f=p-i,a=this.b[c][i],b=this.b[c][(i+1)%this.L];return a+(b-a)*f}
  process(I,O,P){const i=I[0],o=O[0];if(!o||!o.length)return true;const n=o[0].length,r=P.ratio[0];
   if(!i||!i.length){for(const ch of o)ch.fill(0);return true}
   const by=Math.abs(r-1)<.002;
   for(let k=0;k<n;k++){for(let c=0;c<2;c++){const s=i[Math.min(c,i.length-1)][k];this.b[c][this.w]=s}
    if(by){for(let c=0;c<o.length;c++)o[c][k]=this.b[Math.min(c,1)][this.w]}
    else{this.ph+=(1-r)/this.N;this.ph-=Math.floor(this.ph);const p2=(this.ph+.5)%1,g1=Math.sin(Math.PI*this.ph)**2,g2=Math.sin(Math.PI*p2)**2;
     for(let c=0;c<o.length;c++){const cc=Math.min(c,1);o[c][k]=this.rd(cc,this.ph*this.N+2)*g1+this.rd(cc,p2*this.N+2)*g2}}
    this.w=(this.w+1)%this.L}
   return true}}registerProcessor('oa-pitch',OAPitch)`;

  async function build() {
    if (A) { if (A.ctx.state !== 'running') await Promise.race([A.ctx.resume(), new Promise(r => setTimeout(r, 2500))]); return A; }
    const ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'});
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const bq = (type, f, q = .7, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gain; return n; };
    const a = {ctx, g, bq};
    // AIR bus → safety limiter → meters + stream destination
    a.air = g(1); a.lim = ctx.createDynamicsCompressor(); Object.assign(a.lim, {}); a.lim.threshold.value = -2; a.lim.knee.value = 0; a.lim.ratio.value = 20; a.lim.attack.value = .002; a.lim.release.value = .12;
    a.airOut = g(1); a.air.connect(a.lim).connect(a.airOut);
    a.split = ctx.createChannelSplitter(2); a.airOut.connect(a.split);
    a.anL = ctx.createAnalyser(); a.anR = ctx.createAnalyser(); a.anL.fftSize = a.anR.fftSize = 1024; a.split.connect(a.anL, 0); a.split.connect(a.anR, 1);
    a.dest = ctx.createMediaStreamDestination(); a.dest.channelCount = 2; a.airOut.connect(a.dest);
    // inaudible keep-alive tone so the recorder always gets samples (Safari stalls MediaRecorder on a silent graph)
    try { const ko = ctx.createOscillator(); ko.frequency.value = 30; const kg = ctx.createGain(); kg.gain.value = 0.0003; ko.connect(kg).connect(a.dest); ko.start(); a.keep = ko; } catch (e) {}
    a.mon = g(1); a.mon.connect(ctx.destination);
    // MUSIC bed: <audio> → fader → duck → air + monitor
    a.music = $('#oaMusicEl'); a.musicSrc = ctx.createMediaElementSource(a.music);
    a.musicFader = g(S.musicVol); a.duck = g(1); a.musicSrc.connect(a.musicFader).connect(a.duck); a.duck.connect(a.air); a.duck.connect(a.mon);
    // SOUND FX: pads → 3-band EQ → fader → air / cue
    a.sfxIn = g(1); a.sfxLo = bq('lowshelf', 200); a.sfxMid = bq('peaking', 1500, .8); a.sfxHi = bq('highshelf', 6000);
    a.sfxFader = g(S.sfxVol); a.sfxAir = g(S.sfxAir ? 1 : 0); a.sfxCue = g(S.sfxCue ? 1 : 0);
    a.sfxIn.connect(a.sfxLo).connect(a.sfxMid).connect(a.sfxHi).connect(a.sfxFader); a.sfxFader.connect(a.sfxAir).connect(a.air); a.sfxFader.connect(a.sfxCue).connect(a.mon);
    // VOICE: mic → HP → voice changer → EQ → comp → fader → gate(PTT) → air / cue
    a.micIn = g(1); a.micHp = bq('highpass', 70);
    a.fxIn = g(1); a.fxOut = g(1); a.fxBypass = g(0);
    try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], {type: 'application/javascript'})));
      a.pitch = new AudioWorkletNode(ctx, 'oa-pitch', {numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2]}); }
    catch (e) { console.warn('pitch worklet unavailable', e); a.pitch = g(1); a.noPitch = true; }
    // ring modulator: carrier drives a gain's AudioParam
    a.ringDry = g(1); a.ringWet = g(0); a.ringMod = g(0); a.ringOsc = ctx.createOscillator(); a.ringOsc.frequency.value = 50; a.ringOsc.connect(a.ringMod.gain); a.ringOsc.start();
    a.ringSum = g(1);
    // flanger / wobble
    a.flDry = g(1); a.flWet = g(0); a.flDel = ctx.createDelay(.05); a.flDel.delayTime.value = .004; a.flFb = g(.45);
    a.flLfo = ctx.createOscillator(); a.flLfo.frequency.value = .3; a.flDepth = g(.0025); a.flLfo.connect(a.flDepth).connect(a.flDel.delayTime); a.flLfo.start(); a.flSum = g(1);
    a.vHp = bq('highpass', 70); a.vLp = bq('lowpass', 18000); a.vLow = bq('lowshelf', 180); a.vMid = bq('peaking', 1800, 1);
    a.drive = ctx.createWaveShaper(); a.drive.oversample = '2x';
    a.echoDry = g(1); a.echoWet = g(0); a.echoDel = ctx.createDelay(1.5); a.echoDel.delayTime.value = .28; a.echoFb = g(.35); a.echoSum = g(1);
    a.fxIn.connect(a.pitch);
    a.pitch.connect(a.ringDry).connect(a.ringSum); a.pitch.connect(a.ringMod).connect(a.ringWet).connect(a.ringSum);
    a.ringSum.connect(a.flDry).connect(a.flSum); a.ringSum.connect(a.flDel); a.flDel.connect(a.flFb).connect(a.flDel); a.flDel.connect(a.flWet).connect(a.flSum);
    a.flSum.connect(a.vHp).connect(a.vLp).connect(a.vLow).connect(a.vMid).connect(a.drive);
    a.drive.connect(a.echoDry).connect(a.echoSum); a.drive.connect(a.echoDel); a.echoDel.connect(a.echoFb).connect(a.echoDel); a.echoDel.connect(a.echoWet).connect(a.echoSum);
    a.echoSum.connect(a.fxOut);
    a.micLo = bq('lowshelf', 200); a.micMid = bq('peaking', 2000, .9); a.micHi = bq('highshelf', 7000);
    a.micComp = ctx.createDynamicsCompressor(); a.micComp.threshold.value = -24; a.micComp.ratio.value = 4; a.micComp.attack.value = .005; a.micComp.release.value = .2;
    a.micFader = g(S.micVol); a.gate = g(0); a.micAir = g(S.micAir ? 1 : 0); a.micCue = g(S.micCue ? 1 : 0);
    a.micIn.connect(a.micHp); a.micHp.connect(a.fxIn); a.micHp.connect(a.fxBypass);
    a.fxOut.connect(a.micLo); a.fxBypass.connect(a.micLo);
    a.micLo.connect(a.micMid).connect(a.micHi).connect(a.micComp).connect(a.micFader).connect(a.gate);
    a.gate.connect(a.micAir).connect(a.air); a.gate.connect(a.micCue).connect(a.mon);
    a.anMic = ctx.createAnalyser(); a.anMic.fftSize = 512; a.micHp.connect(a.anMic);
    A = a; applyPreset(S.preset, true); applyEq(); applyRouting(); await renderDefaults(); renderPads();
    return a;
  }
  function curve(k) { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = k <= 0 ? x : Math.tanh(x * (1 + k * 12)) / Math.tanh(1 + k * 12); } return c; }
  function applyPreset(id, quiet) {
    const p = PRESETS[id] || PRESETS.normal; S.preset = id; save();
    $$('#oaPresets [data-pre]').forEach(b => b.classList.toggle('lit', b.dataset.pre === id));
    if (!A) return; const t = A.ctx.currentTime, set = (prm, v) => prm.setTargetAtTime(v, t, .03);
    const st = p.st + S.pitch, r = Math.pow(2, st / 12);
    if (!A.noPitch) set(A.pitch.parameters.get('ratio'), r);
    set(A.ringWet.gain, p.ring); set(A.ringDry.gain, 1 - p.ring * .7); A.ringOsc.frequency.setTargetAtTime(p.ringHz || 50, t, .03);
    set(A.flWet.gain, p.fl); A.flLfo.frequency.setTargetAtTime(p.flHz || .01, t, .03); set(A.flDepth.gain, p.flHz ? .0028 : 0);
    set(A.vHp.frequency, p.hp); set(A.vLp.frequency, p.lp); set(A.vLow.gain, p.low || 0); set(A.vMid.gain, p.mid || 0);
    A.drive.curve = curve(p.drive);
    set(A.echoWet.gain, p.echo); A.echoDel.delayTime.setTargetAtTime(p.echoT, t, .05);
    const on = S.voiceFx; set(A.fxIn.gain, on ? 1 : 0); set(A.fxOut.gain, on ? 1 : 0); set(A.fxBypass.gain, on ? 0 : 1);
    $('#oaPitchV').textContent = (S.pitch > 0 ? '+' : '') + S.pitch + ' st'; $('#oaFxName').textContent = S.voiceFx ? p.n.toUpperCase() + (st ? ` ${st > 0 ? '+' : ''}${st}` : '') : 'BYPASS';
    if (!quiet) toast('Voice: ' + p.n);
  }
  function applyEq() { if (!A) return; const t = A.ctx.currentTime;
    [A.micLo, A.micMid, A.micHi].forEach((n, i) => n.gain.setTargetAtTime(S.micEq[i], t, .03)); [A.sfxLo, A.sfxMid, A.sfxHi].forEach((n, i) => n.gain.setTargetAtTime(S.sfxEq[i], t, .03)); }
  function applyRouting() {
    $('#oaMicAir').classList.toggle('lit', S.micAir); $('#oaMicCue').classList.toggle('lit', S.micCue); $('#oaSfxAir').classList.toggle('lit', S.sfxAir); $('#oaSfxCue').classList.toggle('lit', S.sfxCue);
    $('#oaAuto').classList.toggle('lit', S.auto); $('#oaLock').classList.toggle('lit', S.lock); $('#oaV').classList.toggle('lit', S.voiceFx); $('#oaS').classList.toggle('lit', S.micSilence);
    $('#oaMicOn').classList.toggle('lit', S.micOpen); $('#oaPtt').classList.toggle('on', S.micOpen);
    if (!A) return; const t = A.ctx.currentTime;
    A.micAir.gain.setTargetAtTime(S.micAir ? 1 : 0, t, .02); A.micCue.gain.setTargetAtTime(S.micCue ? 1 : 0, t, .02);
    A.sfxAir.gain.setTargetAtTime(S.sfxAir ? 1 : 0, t, .02); A.sfxCue.gain.setTargetAtTime(S.sfxCue ? 1 : 0, t, .02);
    const open = S.micOpen && !S.micSilence; A.gate.gain.setTargetAtTime(open ? 1 : 0, t, open ? .012 : .05);
    A.duck.gain.setTargetAtTime(open && S.auto && S.micAir ? dB(S.duckDb) : 1, t, open ? .08 : .45);
  }

  /* ---------- microphone ---------- */
  async function ensureMic() {
    await build(); if (A.micStream) return true;
    try {
      A.micStream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: S.nsup, autoGainControl: false, channelCount: 1}});
      A.micNode = A.ctx.createMediaStreamSource(A.micStream); A.micNode.connect(A.micIn); $('#oaMicDev').textContent = (A.micStream.getAudioTracks()[0]?.label || 'Microphone').slice(0, 40); return true;
    } catch (e) { toast('Microphone blocked — allow mic access for this site'); $('#oaMicDev').textContent = 'MIC BLOCKED'; return false; }
  }
  async function setMic(open) { if (open && !await ensureMic()) return; S.micOpen = open; applyRouting(); }
  $('#oaMicOn').onclick = () => setMic(!S.micOpen);
  (function () { const b = $('#oaPtt'); let down = false;
    const press = async e => { e.preventDefault(); if (S.lock) { setMic(!S.micOpen); return; } down = true; b.setPointerCapture?.(e.pointerId); await setMic(true); };
    const rel = () => { if (!down || S.lock) return; down = false; setMic(false); };
    b.addEventListener('pointerdown', press); b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && $('#p-onair')?.classList.contains('on') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); if (S.lock) setMic(!S.micOpen); else { down = true; setMic(true); } } });
    addEventListener('keyup', e => { if (e.code === 'Space' && down && !S.lock) { down = false; setMic(false); } }); })();
  $('#oaLock').onclick = () => { S.lock = !S.lock; save(); applyRouting(); };
  $('#oaAuto').onclick = () => { S.auto = !S.auto; save(); applyRouting(); };
  $('#oaV').onclick = () => { S.voiceFx = !S.voiceFx; save(); applyPreset(S.preset, true); applyRouting(); };
  $('#oaS').onclick = () => { S.micSilence = !S.micSilence; save(); applyRouting(); };
  $('#oaMicAir').onclick = () => { S.micAir = !S.micAir; save(); applyRouting(); };
  $('#oaMicCue').onclick = () => { S.micCue = !S.micCue; save(); applyRouting(); if (S.micCue) toast('Mic CUE on — use headphones to avoid feedback'); };
  $('#oaSfxAir').onclick = () => { S.sfxAir = !S.sfxAir; save(); applyRouting(); };
  $('#oaSfxCue').onclick = () => { S.sfxCue = !S.sfxCue; save(); applyRouting(); };
  $$('#oaPresets [data-pre]').forEach(b => b.onclick = async () => { await build(); applyPreset(b.dataset.pre); });
  $('#oaPitch').oninput = e => { S.pitch = +e.target.value; applyPreset(S.preset, true); };

  /* faders (vertical, drag or wheel) */
  function fader(el, key, onset) {
    const cap = el.querySelector('.cap-k'); const draw = () => { cap.style.bottom = `calc(${S[key] * 100}% - ${S[key] * 26}px)`; el.setAttribute('aria-valuenow', Math.round(S[key] * 100));
      el.querySelector('.fv').textContent = S[key] <= 0.001 ? '-∞' : (20 * Math.log10(S[key])).toFixed(1); };
    const set = v => { S[key] = Math.max(0, Math.min(1, v)); draw(); onset(S[key]); save(); };
    const at = e => { const r = el.querySelector('.slot').getBoundingClientRect(); return 1 - (e.clientY - r.top) / r.height; };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); set(at(e)); const mv = ev => set(at(ev)); el.onpointermove = mv; el.onpointerup = () => { el.onpointermove = null; }; });
    el.addEventListener('wheel', e => { e.preventDefault(); set(S[key] - Math.sign(e.deltaY) * .03); }, {passive: false});
    el.addEventListener('dblclick', () => set(.8)); el.addEventListener('keydown', e => { if (e.key === 'ArrowUp') set(S[key] + .02); if (e.key === 'ArrowDown') set(S[key] - .02); });
    draw();
  }
  fader($('#oaFMusic'), 'musicVol', v => A && A.musicFader.gain.setTargetAtTime(v * v * 1.25, A.ctx.currentTime, .02));
  fader($('#oaFMic'), 'micVol', v => A && A.micFader.gain.setTargetAtTime(v * v * 2, A.ctx.currentTime, .02));
  fader($('#oaFSfx'), 'sfxVol', v => A && A.sfxFader.gain.setTargetAtTime(v * v * 1.25, A.ctx.currentTime, .02));

  /* ---------- EQ / Config sheets ---------- */
  function sheet(title, html, onmount) { const m = $('#oaSheet'); m.hidden = false; m.innerHTML = `<div class="plate box oa-sheet-in"><h3>${esc(title)}<span style="flex:1"></span><button class="cap" data-close>✕ Close</button></h3>${html}</div>`;
    m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; }; onmount && onmount(m); }
  function eqSheet(which) { const arr = which === 'mic' ? S.micEq : S.sfxEq; const names = ['LOW 200 Hz', 'MID ' + (which === 'mic' ? '2 kHz' : '1.5 kHz'), 'HIGH ' + (which === 'mic' ? '7 kHz' : '6 kHz')];
    sheet(which === 'mic' ? 'VOICE EQ' : 'SOUND FX EQ', `<div class="oa-eq">${names.map((n, i) => `<label class="silk">${n}<input type="range" min="-12" max="12" step="0.5" value="${arr[i]}" data-i="${i}"><b class="digits">${arr[i] > 0 ? '+' : ''}${arr[i]} dB</b></label>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="cap" data-flat>Flat</button></div>`, m => {
      m.querySelectorAll('input').forEach(inp => inp.oninput = () => { arr[+inp.dataset.i] = +inp.value; inp.nextElementSibling.textContent = `${inp.value > 0 ? '+' : ''}${inp.value} dB`; build().then(applyEq); save(); });
      m.querySelector('[data-flat]').onclick = () => { arr.fill(0); save(); build().then(applyEq); eqSheet(which); }; }); }
  $('#oaMicEq').onclick = () => eqSheet('mic'); $('#oaSfxEq').onclick = () => eqSheet('sfx');
  $('#oaConfig').onclick = () => sheet('VOICE FX CONFIG', `<div class="kv oa-cfg">
      <span>Auto-duck depth</span><span><input type="range" min="-30" max="-3" value="${S.duckDb}" id="cfDuck"> <b id="cfDuckV">${S.duckDb} dB</b></span>
      <span>Noise suppression</span><span><button class="cap ${S.nsup ? 'lit' : ''}" id="cfNs">${S.nsup ? 'ON' : 'OFF'}</button></span>
      <span>Microphone</span><span id="cfDev">${esc($('#oaMicDev').textContent)}</span>
      <span>Keys</span><span>SPACE = press to talk (or toggle when Lock Mic is lit)</span>
      <span>V / S</span><span>V = voice changer in/out · S = silence the mic instantly</span></div>`, m => {
      m.querySelector('#cfDuck').oninput = e => { S.duckDb = +e.target.value; m.querySelector('#cfDuckV').textContent = S.duckDb + ' dB'; save(); applyRouting(); };
      m.querySelector('#cfNs').onclick = async e => { S.nsup = !S.nsup; save(); e.target.textContent = S.nsup ? 'ON' : 'OFF'; e.target.classList.toggle('lit', S.nsup);
        if (A && A.micStream) { A.micStream.getTracks().forEach(t => t.stop()); A.micNode.disconnect(); A.micStream = null; if (S.micOpen) await ensureMic(); } }; });

  /* ---------- meters (real levels from the air bus) ---------- */
  const mBuf = new Float32Array(1024); const hold = [{v: -60, t: 0}, {v: -60, t: 0}];
  function lvl(an) { an.getFloatTimeDomainData(mBuf); let p = 0; for (let i = 0; i < mBuf.length; i++) { const x = Math.abs(mBuf[i]); if (x > p) p = x; } return p > 1e-6 ? 20 * Math.log10(p) : -90; }
  function meterLoop() {
    const cv = $('#oaMeter'); if (cv && cv.offsetParent) { const x = cv.getContext('2d'), W = cv.width = cv.clientWidth * devicePixelRatio, H = cv.height = cv.clientHeight * devicePixelRatio;
      x.clearRect(0, 0, W, H); const ls = A ? [lvl(A.anL), lvl(A.anR)] : [-90, -90]; const bw = W * .3, now = performance.now();
      ls.forEach((v, c) => { const segs = 30, x0 = c ? W * .62 : W * .08; v = Math.max(-60, Math.min(0, v)); if (v >= hold[c].v || now - hold[c].t > 1200) hold[c] = {v, t: now};
        for (let i = 0; i < segs; i++) { const db = -60 + (i + 1) * 2, y = H - (i + 1) * (H / segs), lit = v >= db - 2; x.fillStyle = db > -3 ? (lit ? '#ff3b30' : '#3a0d0b') : db > -12 ? (lit ? '#ffb028' : '#3a2a08') : (lit ? '#3cff6e' : '#0b2a12');
          if (lit) { x.shadowColor = x.fillStyle; x.shadowBlur = 6 * devicePixelRatio; } else x.shadowBlur = 0; x.fillRect(x0, y + 1, bw, H / segs - 2 * devicePixelRatio); }
        x.shadowBlur = 0; const hy = H - ((hold[c].v + 60) / 60) * H; if (hold[c].v > -59) { x.fillStyle = '#fff'; x.fillRect(x0, hy, bw, 2 * devicePixelRatio); } });
      $('#oaMeterVal').textContent = A ? ls.map(v => v < -59 ? '-∞' : v.toFixed(1)).join(' / ') : '— / —'; }
    const ml = $('#oaMicLed'); if (ml) { const v = A && A.micStream ? lvl(A.anMic) : -90; ml.className = 'led ' + (v > -6 ? 'on red' : v > -30 ? 'on' : ''); }
    requestAnimationFrame(meterLoop);
  }
  requestAnimationFrame(meterLoop);

  /* ---------- music bed (what plays under you when live from this browser) ---------- */
  const MB = {list: [], i: -1};
  $('#oaMusicFiles').onchange = e => { const f = [...e.target.files]; if (!f.length) return; MB.list.push(...f.map(x => ({name: x.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(x)}))); if (MB.i < 0) musicGo(0); renderMB(); e.target.value = ''; };
  async function musicGo(i) { await build(); if (!MB.list.length) return; MB.i = (i + MB.list.length) % MB.list.length; A.music.src = MB.list[MB.i].url; await A.music.play().catch(() => {}); renderMB(); }
  function renderMB() { $('#oaMusicT').textContent = MB.i >= 0 ? MB.list[MB.i].name : 'No music loaded — add files (AutoDJ is paused while you are live)'; $('#oaMusicPlay').textContent = A && !A.music.paused ? '❚❚' : '▶'; $('#oaMusicN').textContent = MB.list.length ? `${MB.i + 1}/${MB.list.length}` : ''; }
  $('#oaMusicPlay').onclick = async () => { await build(); if (MB.i < 0) return $('#oaMusicFiles').click(); if (A.music.paused) await A.music.play(); else A.music.pause(); renderMB(); };
  $('#oaMusicNext').onclick = () => musicGo(MB.i + 1);
  $('#oaMusicEl').onended = () => musicGo(MB.i + 1);

  /* ---------- Sound FX pads ---------- */
  const DEF = [
    ['Applause', 4], ['Boing', 1.1], ['Booing', 2.6], ['Crowd', 4], ['Ding', 2], ['Eagle', 1.8], ['Air Horn', 2.2], ['Phone Ring', 3], ['School Bell', 2.6], ['Rimshot', 1.2], ['Laser', .6], ['Siren', 3],
    ['Hydraulic Hop', 1.6], ['Record Scratch', .9], ['Rewind', 1.5], ['Bass Drop', 2.5], ['Ka-Ching', 1.4], ['Whoosh', 1.1], ['Explosion', 2.8], ['Drum Roll', 2.5], ['Radio Static', 1.6], ['Countdown', 3.2], ['Heartbeat', 2.4], ['Thunder', 3.5]];
  const SYN = {
    'Applause': (t, d, R) => R.noiseEnv(t) * R.hp(), 'Boing': t => Math.sin(2 * Math.PI * (160 * t + 40 * Math.sin(2 * Math.PI * 7 * t) / 7 + 120 * t * t)) * Math.exp(-2.6 * t),
    'Booing': (t, d, R) => R.voices(t, [118, 121, 126, 131, 140], 5) * Math.min(1, t * 3) * Math.min(1, (d - t) * 2) * .55,
    'Crowd': (t, d, R) => (R.bp(R.n()) * (.6 + .4 * Math.sin(t * 2.3) * Math.sin(t * 5.1)) + R.voices(t, [180, 233, 290, 340], 4) * .15) * Math.min(1, t * 2, (d - t) * 2),
    'Ding': t => [1, 2.76, 5.4].reduce((s, m, i) => s + Math.sin(2 * Math.PI * 1320 * m * t) * Math.exp(-t * (2 + i * 3)) / (i + 1), 0) * .6,
    'Eagle': (t, d, R) => { const k = t % .6, f = 2900 - 1500 * k / .6 + 140 * Math.sin(2 * Math.PI * 32 * t); R.ph += 2 * Math.PI * f / R.sr; return (Math.sin(R.ph) + .25 * R.n()) * Math.exp(-k * 3) * (k < .5 ? 1 : (0.6 - k) * 10) * .5; },
    'Air Horn': (t, d, R) => { const on = (t % .75) < .62 && t < 2.1; return on ? Math.tanh(3 * R.voices(t, [466, 470, 587, 592], 4)) * .6 : 0; },
    'Phone Ring': t => { const on = (t % 1.5) < 1 && ((t * 20) % 1) < .5; return on ? (Math.sin(2 * Math.PI * 440 * t) + Math.sin(2 * Math.PI * 480 * t)) * .35 : 0; },
    'School Bell': t => [1, 2.4, 4.1].reduce((s, m, i) => s + Math.sin(2 * Math.PI * 900 * m * t) / (i + 1), 0) * (.55 + .45 * Math.sin(2 * Math.PI * 18 * t)) * Math.min(1, (2.6 - t) * 2) * .45,
    'Rimshot': (t, d, R) => { const h = (t0, f) => t > t0 ? Math.sin(2 * Math.PI * f * (t - t0) * (1 - .3 * (t - t0))) * Math.exp(-(t - t0) * 14) : 0; return h(0, 190) * .7 + h(.18, 150) * .7 + (t > .36 ? R.hp() * Math.exp(-(t - .36) * 4) * .45 : 0); },
    'Laser': t => Math.sin(2 * Math.PI * (2200 * t - 1600 * t * t * 1.4)) * Math.exp(-t * 4) * .7,
    'Siren': (t, d, R) => { const f = 900 + 350 * Math.sin(2 * Math.PI * .7 * t); R.ph += 2 * Math.PI * f / R.sr; return (Math.sin(R.ph) + .3 * Math.sin(3 * R.ph)) * .45 * Math.min(1, t * 6, (d - t) * 3); },
    'Hydraulic Hop': (t, d, R) => (t < .9 ? R.hp() * Math.exp(-t * 3.5) * .55 : 0) + (t > .9 ? Math.sin(2 * Math.PI * 55 * (t - .9) * (1 - (t - .9))) * Math.exp(-(t - .9) * 9) * .9 : 0) + (t > .9 && t < .95 ? R.n() * .4 : 0),
    'Record Scratch': (t, d, R) => { const f = 300 + 1200 * Math.abs(Math.sin(2 * Math.PI * 3.3 * t)); R.ph += 2 * Math.PI * f / R.sr; return (Math.sign(Math.sin(R.ph)) * .25 + R.bp(R.n()) * .8) * Math.exp(-t * 1.2) * .7; },
    'Rewind': (t, d, R) => { const f = 220 * Math.pow(2, t * 3); R.ph += 2 * Math.PI * f / R.sr; return (Math.sin(R.ph) * .5 + Math.sin(R.ph * 1.5) * .3) * (.5 + .5 * Math.sin(2 * Math.PI * 22 * t)) * Math.min(1, (d - t) * 4) * .6; },
    'Bass Drop': (t, d, R) => { const f = 30 + 170 * Math.exp(-t * 2.2); R.ph += 2 * Math.PI * f / R.sr; return Math.tanh(1.6 * Math.sin(R.ph)) * Math.min(1, t * 40) * Math.exp(-t * .7) * .85; },
    'Ka-Ching': (t, d, R) => (t < .12 ? R.hp() * (1 - t / .12) * .6 : 0) + (t > .1 ? [1, 2.3, 3.9].reduce((s, m, i) => s + Math.sin(2 * Math.PI * 1980 * m * (t - .1)) * Math.exp(-(t - .1) * (3 + i * 2)) / (i + 1), 0) * .5 : 0),
    'Whoosh': (t, d, R) => R.bp(R.n(), 400 + 3000 * Math.sin(Math.PI * t / d)) * Math.sin(Math.PI * t / d) ** 2 * 1.2,
    'Explosion': (t, d, R) => (R.lp(R.n(), .02) * 6 + Math.sin(2 * Math.PI * 38 * t) * .6) * Math.exp(-t * 1.6) * Math.min(1, t * 200) * .8,
    'Drum Roll': (t, d, R) => R.hp() * (.4 + .6 * Math.abs(Math.sin(2 * Math.PI * 9 * t))) * Math.min(1, t / 2) * (t > 2.3 ? Math.exp(-(t - 2.3) * 30) + 1.2 : 1) * .55,
    'Radio Static': (t, d, R) => (R.n() * .4 + Math.sin(2 * Math.PI * (600 + 900 * t) * t) * .2 * (t > 1 ? 1 : 0)) * Math.min(1, (d - t) * 5),
    'Countdown': t => { const k = t % 1, f = t > 3 ? 1760 : 880; return k < .15 && t < 3.15 ? Math.sin(2 * Math.PI * f * t) * .5 : 0; },
    'Heartbeat': t => { const k = t % .8, b = x => x > 0 ? Math.sin(2 * Math.PI * 48 * x) * Math.exp(-x * 25) : 0; return (b(k) + b(k - .22) * .7) * .95; },
    'Thunder': (t, d, R) => R.lp(R.n(), .01 + .02 * Math.exp(-t)) * 9 * (Math.min(1, t * 8) * Math.exp(-t * .8)) * (1 + .6 * Math.sin(t * 5)),
  };
  function synth(name, dur, sr) {
    const n = Math.round(dur * sr), L = new Float32Array(n), Rr = new Float32Array(n);
    let seed = [...name].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const claps = Array.from({length: 260}, () => ({t: Math.pow(rnd(), .8) * dur * .92, a: .4 + rnd() * .6}));
    const R = {sr, ph: 0, n: () => rnd() * 2 - 1, _hp: 0, _hx: 0, _bp1: 0, _bp2: 0, _lp: 0, _voice: [],
      hp() { const x = this.n(), y = .9 * (this._hp + x - this._hx); this._hx = x; this._hp = y; return y; },
      bp(x, f = 1200) { const a = Math.min(.9, 2 * Math.PI * f / sr); this._bp1 += a * (x - this._bp1); this._bp2 += a * .5 * (this._bp1 - this._bp2); return (this._bp1 - this._bp2) * 2.5; },
      lp(x, a) { this._lp += a * (x - this._lp); return this._lp; },
      voices(t, fs, k) { let s = 0; fs.forEach((f, i) => { this._voice[i] = (this._voice[i] || rnd()) + (f * (1 + .01 * Math.sin(t * (3 + i)))) / sr; s += (this._voice[i] % 1) * 2 - 1; }); return s / k; },
      noiseEnv(t) { let e = 0; for (const c of claps) { const dt = t - c.t; if (dt >= 0 && dt < .05) e += c.a * Math.exp(-dt / .011); } return Math.min(1.4, e) * Math.min(1, (dur - t) * 1.2) * .7; } };
    const f = SYN[name];
    for (let i = 0; i < n; i++) { const t = i / sr, v = f(t, dur, R); L[i] = v; Rr[i] = v; }
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i])); const k = pk > 0 ? .7 / pk : 1;      // normalize to -3 dBFS
    for (let i = 0; i < n; i++) { const fade = Math.min(1, i / 64, (n - i) / 256); L[i] *= k * fade; Rr[i] = L[i]; }
    return [L, Rr];
  }
  const PADS = []; // 36 pads: pages 1–2 built-in drops (replaceable), page 3 empty slots for your own
  for (let i = 0; i < 36; i++) PADS.push(i < DEF.length ? {name: DEF[i][0], dur: DEF[i][1], builtin: true} : {name: '', dur: 0});
  async function renderDefaults() {
    for (let i = 0; i < PADS.length; i++) { const p = PADS[i]; const u = await idb('get', 'pad' + i);
      if (u && u.blob) { try { p.buffer = await A.ctx.decodeAudioData(await u.blob.arrayBuffer()); p.name = u.name; p.dur = p.buffer.duration; p.user = true; continue; } catch (e) {} }
      if (u && u.cleared) { Object.assign(p, {name: '', dur: 0, buffer: null, user: false}); continue; }
      if (p.builtin) { const [l, r] = synth(DEF[i][0], DEF[i][1], A.ctx.sampleRate); const b = A.ctx.createBuffer(2, l.length, A.ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); p.buffer = b; p.dur = b.duration; } }
  }
  const playing = new Set();
  async function fire(i) { await build(); const p = PADS[i]; if (!p.buffer) return padMenu(i);
    if (p.src) { try { p.src.stop(); } catch (e) {} }   // tap again = restart
    const s = A.ctx.createBufferSource(); s.buffer = p.buffer; s.connect(A.sfxIn); s.start(); p.src = s; p.t0 = A.ctx.currentTime; playing.add(s);
    s.onended = () => { playing.delete(s); if (p.src === s) p.src = null; renderPads(); }; renderPads(); }
  $('#oaStop').onclick = () => { playing.forEach(s => { try { s.stop(); } catch (e) {} }); playing.clear(); renderPads(); };
  let MENU = false; $('#oaMenu').onclick = () => { MENU = !MENU; $('#oaMenu').classList.toggle('lit', MENU); $('#oaPads').classList.toggle('menu', MENU); if (MENU) toast('Menu: tap a pad to load your own drop, rename or reset it'); };
  function renderPads() { const pg = S.page; $('#oaPage').textContent = `PAGE ${pg + 1}/3`;
    $('#oaPads').innerHTML = PADS.slice(pg * 12, pg * 12 + 12).map((p, k) => { const i = pg * 12 + k; return `<button class="oa-pad ${p.src ? 'hot' : ''} ${p.buffer ? '' : 'empty'} ${p.user ? 'user' : ''}" data-i="${i}">
      <span class="pn">${p.buffer ? esc(p.name) : '＋ LOAD DROP'}</span><span class="pd digits">${p.buffer ? p.dur.toFixed(1) + 's' : ''}</span><i class="pk">${k + 1}</i></button>`; }).join(''); }
  $('#oaPads').addEventListener('click', e => { const b = e.target.closest('.oa-pad'); if (!b) return; const i = +b.dataset.i; MENU ? padMenu(i) : fire(i); });
  $('#oaPads').addEventListener('contextmenu', e => { const b = e.target.closest('.oa-pad'); if (!b) return; e.preventDefault(); padMenu(+b.dataset.i); });
  (function () { let tm; $('#oaPads').addEventListener('touchstart', e => { const b = e.target.closest('.oa-pad'); if (!b) return; tm = setTimeout(() => { tm = null; padMenu(+b.dataset.i); }, 650); }, {passive: true});
    $('#oaPads').addEventListener('touchend', () => clearTimeout(tm)); })();
  $('#oaPrev').onclick = () => { S.page = (S.page + 2) % 3; save(); renderPads(); }; $('#oaNext').onclick = () => { S.page = (S.page + 1) % 3; save(); renderPads(); };
  function padMenu(i) { const p = PADS[i];
    sheet(`PAD ${i % 12 + 1} · PAGE ${Math.floor(i / 12) + 1}`, `<div class="kv oa-cfg"><span>Name</span><span><input class="input" id="pmName" maxlength="24" value="${esc(p.name)}" placeholder="Drop name"></span>
      <span>Sound</span><span>${p.buffer ? `${p.user ? 'Your file' : 'Built-in'} · ${p.dur.toFixed(1)} s` : 'Empty'}</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"><label class="cap blue lit oa-file">⬆ Load audio file<input type="file" accept="audio/*" id="pmFile" hidden></label>
      <button class="cap" id="pmPrev" ${p.buffer ? '' : 'disabled'}>▶ Preview (cue)</button><button class="cap green lit" id="pmSave">Save name</button>
      <button class="cap amber" id="pmReset" ${DEF[i] ? '' : 'hidden'}>Reset to built-in</button><button class="cap red" id="pmClear">Clear pad</button></div>
      <p class="sub2" style="margin-top:10px">Drops you load are kept in this browser on this device (MP3, WAV, M4A, OGG).</p>`, m => {
      m.querySelector('#pmFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; await build();
        try { const buf = await A.ctx.decodeAudioData(await f.arrayBuffer()); const name = (m.querySelector('#pmName').value.trim() && p.user ? m.querySelector('#pmName').value.trim() : f.name.replace(/\.[^.]+$/, '')).slice(0, 24);
          Object.assign(p, {buffer: buf, name, dur: buf.duration, user: true}); await idb('put', 'pad' + i, {name, blob: f}); renderPads(); m.hidden = true; toast(`Loaded “${name}”`); }
        catch (x) { toast('Could not read that audio file'); } };
      m.querySelector('#pmSave').onclick = async () => { const n = m.querySelector('#pmName').value.trim().slice(0, 24); if (!n) return; p.name = n;
        const cur = await idb('get', 'pad' + i); await idb('put', 'pad' + i, cur && cur.blob ? {...cur, name: n} : {name: n, renamedBuiltin: true}); renderPads(); m.hidden = true; };
      m.querySelector('#pmPrev').onclick = async () => { await build(); const s = A.ctx.createBufferSource(); s.buffer = p.buffer; s.connect(A.mon); s.start(); };
      m.querySelector('#pmReset').onclick = async () => { await idb('del', 'pad' + i); Object.assign(p, {name: DEF[i][0], user: false}); await build(); const [l, r] = synth(DEF[i][0], DEF[i][1], A.ctx.sampleRate);
        const b = A.ctx.createBuffer(2, l.length, A.ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); p.buffer = b; p.dur = b.duration; renderPads(); m.hidden = true; };
      m.querySelector('#pmClear').onclick = async () => { await idb('put', 'pad' + i, {cleared: true}); Object.assign(p, {name: '', dur: 0, buffer: null, user: false}); renderPads(); m.hidden = true; }; }); }
  // IndexedDB for user drops
  let DBP; function idb(op, key, val) { DBP = DBP || new Promise((res, rej) => { const r = indexedDB.open('jetlife-onair', 1); r.onupgradeneeded = () => r.result.createObjectStore('pads'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return DBP.then(db => new Promise((res, rej) => { const tx = db.transaction('pads', op === 'get' ? 'readonly' : 'readwrite'), st = tx.objectStore('pads');
      const rq = op === 'get' ? st.get(key) : op === 'put' ? st.put(val, key) : st.delete(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); })).catch(() => null); }
  // renamed built-ins keep their new name
  const _rd = renderDefaults; renderDefaults = async function () { await _rd(); for (let i = 0; i < PADS.length; i++) { const u = await idb('get', 'pad' + i); if (u && u.renamedBuiltin && PADS[i].builtin && !PADS[i].user) PADS[i].name = u.name; } };

  /* ---------- GO LIVE ---------- */
  const L = {ws: null, rec: null, t0: 0, bytes: 0, macState: null, timer: 0};
  function setSrc(v) { S.src = v; save(); $$('#oaSrc [data-src]').forEach(b => b.classList.toggle('lit', b.dataset.src === v));
    $('#oaSrcNote').innerHTML = v === 'browser' ? 'Mic, voice changer, drops and the music bed below go out from <b>this browser</b>. AutoDJ steps aside while you are on, and comes back when you end.'
      : 'Tells the <b>ET Broadcaster Mac app</b> to go live with its own decks and input (it must be open and linked). The voice changer and pads here then only play in your headphones.';
    renderLive(); }
  $$('#oaSrc [data-src]').forEach(b => b.onclick = () => { if (L.ws || S.mode === 'live') return toast('End live first, then switch'); setSrc(b.dataset.src); });
  function setMode(m, detail) { S.mode = m; renderLive(detail); document.body.classList.toggle('oa-live', m === 'live'); }
  function renderLive(detail) {
    const b = $('#oaGo'), st = $('#oaState'), sub = $('#oaStateSub'); const m = S.mode;
    b.classList.toggle('live', m === 'live'); b.classList.toggle('busy', m === 'connecting');
    b.querySelector('.gl').textContent = m === 'live' ? 'END LIVE' : m === 'connecting' ? 'CONNECTING…' : 'GO LIVE';
    st.textContent = m === 'live' ? 'ON AIR' : m === 'connecting' ? 'CONNECTING' : m === 'error' ? 'NOT LIVE' : 'READY';
    st.className = 'digits ' + (m === 'live' ? 'glow-r' : m === 'error' ? 'glow-a' : 'glow-g');
    if (detail !== undefined) sub.textContent = detail;
    const np = window.NP_STATE || {}; const warn = $('#oaWarn');
    warn.hidden = !(np.mode === 'safe' || np.mode === 'off');
    warn.innerHTML = np.mode === 'off' ? '■ Station is OFF AIR — press RESTORE before going live.' : '▲ KILL (SAFE) is on: the live input is gated, so listeners won’t hear you until you press RESTORE.';
  }
  async function goLive() {
    if (S.mode === 'live' || S.mode === 'connecting') return endLive();
    if (S.src === 'mac') return macCmd('golive.start');
    await build();
    if (!confirm('GO LIVE from this browser? AutoDJ steps aside and listeners hear your mic, drops and music bed.')) return;
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4'];
    const mime = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)); if (!mime) return setMode('error', 'This browser cannot record audio for streaming (MediaRecorder missing).');
    if (A && A.ctx.state !== 'running') { try { await Promise.race([A.ctx.resume(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {} }
    if (A && A.ctx.state !== 'running') return setMode('error', 'Audio is asleep on this device (' + A.ctx.state + '). Tap ARM AUDIO / the screen, then press GO LIVE again.');
    setMode('connecting', 'Opening the live line…');
    const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws/live-source?mime=' + encodeURIComponent(mime)); ws.binaryType = 'arraybuffer'; L.ws = ws; L.bytes = 0;
    let opened = false; clearTimeout(L.wd); clearInterval(L.wd2);
    L.wd = setTimeout(() => { if (S.mode === 'connecting') { setMode('error', opened ? `Connected but the station never confirmed (${(L.bytes / 1024).toFixed(0)} KB sent). Check the mic / audio permission and try again.` : 'Could not reach the live line in 12 s. Check your connection and sign-in, then try again.'); stopRec(); try { ws.close(); } catch (e) {} } }, 12000);
    ws.onopen = () => { opened = true; L.sentAt = Date.now(); $('#oaStateSub').textContent = 'Line open — starting the encoder…';
      L.wd2 = setInterval(() => { if (S.mode === 'live' && Date.now() - L.lastData > 6000) { setMode('error', 'Audio stopped flowing from this browser (screen locked or audio asleep?). Press GO LIVE again.'); stopRec(); try { ws.close(); } catch (e) {} } }, 2000);
      const rec = new MediaRecorder(A.dest.stream, {mimeType: mime, audioBitsPerSecond: 192000}); L.rec = rec;
      L.lastData = Date.now(); rec.ondataavailable = async e => { if (e.data.size && ws.readyState === 1) { ws.send(await e.data.arrayBuffer()); L.bytes += e.data.size; L.lastData = Date.now(); if (S.mode === 'connecting') $('#oaStateSub').textContent = `Line open — ${(L.bytes / 1024).toFixed(0)} KB sent, waiting for the station…`; } };
      rec.start(250); L.t0 = Date.now(); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'status' && m.state === 'live') { clearTimeout(L.wd); setMode('live', 'Live from this browser'); clearInterval(L.timer); L.timer = setInterval(tick, 500); toast('You are LIVE'); }
      else if (m.type === 'error') { setMode('error', 'Server said: ' + m.detail); stopRec(); } };
    ws.onclose = ev => { stopRec(); clearInterval(L.timer); clearTimeout(L.wd); clearInterval(L.wd2); L.ws = null;
      if (S.mode === 'live') setMode('idle', 'Live ended — AutoDJ is back');
      else if (!opened) setMode('error', 'Browser GO LIVE is not switched on at the station yet (live relay missing). Use “Mac app” or ask Rosco to finish the server step.');
      else if (S.mode !== 'error') setMode('idle', 'Live line closed'); };
  }
  function tick() { const s = (Date.now() - L.t0) / 1000; $('#oaTimer').textContent = mmss(s); $('#oaStateSub').textContent = `Live from this browser · ${(L.bytes / 1024 / 1024).toFixed(1)} MB sent`; }
  function stopRec() { try { L.rec && L.rec.state !== 'inactive' && L.rec.stop(); } catch (e) {} L.rec = null; }
  async function endLive() {
    if (S.src === 'mac') return macCmd('golive.stop');
    stopRec(); setTimeout(() => { try { L.ws && L.ws.close(1000, 'end'); } catch (e) {} }, 300); setMode('idle', 'Live ended — AutoDJ is back'); $('#oaTimer').textContent = '0:00';
  }
  $('#oaGo').onclick = goLive;
  // Mac app remote (existing server endpoints: /api/remote/state, /api/studio/cmd)
  async function macPoll() { if (S.src !== 'mac' || !$('#p-onair')?.classList.contains('on')) return;
    try { const st = await (window.ETB_API || (() => Promise.reject()))('/api/remote/state'); const s = st.studio || {}; L.macState = s; const on = !!(s.status && s.status.live && s.status.live.on);
      if (!s.connected) setMode('error', 'The Mac app is not open/linked right now.');
      else setMode(on ? 'live' : 'idle', on ? 'Live from the Mac app' : `Mac app linked · ${s.status?.live?.state || 'ready'}`); } catch (e) {} }
  setInterval(macPoll, 4000);
  async function macCmd(cmd) {
    if (!confirm(cmd === 'golive.start' ? 'Tell the Mac app to GO LIVE now?' : 'Tell the Mac app to END LIVE (AutoDJ resumes)?')) return;
    setMode('connecting', 'Sending to the Mac…');
    try { const r = await window.ETB_API('/api/studio/cmd', {method: 'POST', body: JSON.stringify({cmd})}); if (!r.ok) setMode('error', 'Mac said: ' + (r.detail || 'no')); else { toast(r.detail || 'Done on the Mac'); setTimeout(macPoll, 1200); } }
    catch (e) { setMode('error', 'Could not reach the Mac app: ' + e.message); }
  }
  // initial UI
  setSrc(S.src); applyPreset(S.preset, true); applyRouting(); renderPads(); renderMB();
  $('#oaPitch').value = S.pitch;
  $('#oaArm').onclick = async () => { await build(); $('#oaArm').hidden = true; toast('Audio armed'); };
  window.OA = {build, S, PADS, fire, applyPreset, setMic, get A() { return A; }, L};
  if (DEMO) document.addEventListener('DOMContentLoaded', () => {});
})();
