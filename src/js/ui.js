/* ---------- volume control (音量調節) ---------- */
/* One shared level for every preview this page plays itself: the
   plain #audio element and both DJ decks. The DJ crossfade
   multiplies its equal-power fade factor by volGain() on every
   tick, so lowering the volume mid-fade keeps the fade's shape,
   and every deck reset in the DJ code lands on volGain() too.
   The speaker button toggles mute on wide screens; on phones
   (≤720px, where the player wraps to two rows) it instead opens
   a small popover holding the slider, so the bar never grows a
   third row — dragging that slider to 0 is the phone's mute.
   The immersive view carries a twin control and syncVolUI keeps
   both pairs in step. The setting (level + mute) persists in
   this browser's localStorage only and is restored on the next
   visit; the default is 100%. The official Apple Music embed's
   volume cannot be controlled from here and stays out of scope. */
let volPct = 100, volMuted = false;
try{
  const rawV = storage.get(LS_VOL_KEY);
  if(rawV){ const o = JSON.parse(rawV); if(o && typeof o === "object"){
    if(typeof o.v === "number" && isFinite(o.v)) volPct = Math.min(100, Math.max(0, Math.round(o.v)));
    volMuted = !!o.m;
  } }
}catch(e){ /* storage blocked (private mode etc.): run at the default level */ }
function saveVolume(){ storage.setJSON(LS_VOL_KEY, { v:volPct, m:volMuted }); }
function volGain(){ return volMuted ? 0 : volPct/100; }
const ICON_VOL_HIGH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.6v4.8h3.4L12 19V5L7.4 9.6H4z" fill="currentColor" stroke="none"/><path d="M15.6 9.4a3.8 3.8 0 0 1 0 5.2"/><path d="M18.2 6.9a7.2 7.2 0 0 1 0 10.2"/></svg>';
const ICON_VOL_LOW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.6v4.8h3.4L12 19V5L7.4 9.6H4z" fill="currentColor" stroke="none"/><path d="M15.6 9.4a3.8 3.8 0 0 1 0 5.2"/></svg>';
const ICON_VOL_MUTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 9.6v4.8h3.4L12 19V5L7.4 9.6H4z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
function volIconHtml(){
  if(volMuted || volPct === 0) return ICON_VOL_MUTE;
  return volPct < 50 ? ICON_VOL_LOW : ICON_VOL_HIGH;
}
function syncVolUI(){
  const icon = volIconHtml();
  const mutedNow = volMuted || volPct === 0;
  [["#volBtn", "#volSlider", "#volPct", true], ["#immVolBtn", "#immVolSlider", "#immVolPct", false]].forEach(function(t){
    const b = $(t[0]);
    if(b){
      b.innerHTML = icon;
      /* The player button opens the slider popover on phones, so
         there it is named for the volume, not for muting. */
      b.setAttribute("aria-label", t[3] && window.innerWidth <= 720 ? "音量調節" : (mutedNow ? "ミュートを解除" : "ミュート"));
    }
    const s = $(t[1]);
    if(s){ s.value = String(volPct); s.style.setProperty("--vp", volPct + "%"); }
    const p = $(t[2]);
    if(p) p.textContent = (volMuted ? 0 : volPct) + "%";
  });
}
function applyVolume(){
  const g = volGain();
  /* Mid-crossfade the decks belong to djFadeTick, which already
     multiplies by volGain(); leave them to it. */
  if(!dj.fading){ audio.volume = g; audioB.volume = g; }
  syncVolUI();
}
function setVolume(pct){
  volPct = Math.min(100, Math.max(0, Math.round(pct) || 0));
  if(volPct > 0) volMuted = false;
  saveVolume();
  applyVolume();
}
function toggleMute(){
  volMuted = !volMuted;
  saveVolume();
  applyVolume();
}
["#volSlider", "#immVolSlider"].forEach(function(sel){
  const s = $(sel);
  if(s) s.addEventListener("input", ()=>setVolume(parseInt(s.value, 10)));
});
$("#volBtn").addEventListener("click", ()=>{
  if(window.innerWidth <= 720){ $("#pVol").classList.toggle("open"); return; }
  toggleMute();
});
$("#immVolBtn").addEventListener("click", toggleMute);
document.addEventListener("click", (e)=>{
  const pv = $("#pVol");
  if(pv && pv.classList.contains("open") && !(e.target.closest && e.target.closest("#pVol"))) pv.classList.remove("open");
});
applyVolume();

/* ---------- pseudo waveform (疑似波形バー) ---------- */
/* Not audio analysis: each song's bar shape is generated
   deterministically from its title / release / duration with a
   seeded PRNG (FNV-1a hash + xorshift), smoothed and shaped by an
   envelope, so the same song always shows the same waveform.
   Playback progress colours the bars up to the playhead
   (setWaveProgress, driven by timeupdate); while playing, a
   stepped pulse flows along the row via CSS animation whose delay
   travels bar to bar. Tapping a waveform seeks the preview. */
const WAVE_N = 48;
const waveCache = new Map();
function waveSeed(str){
  let h = 2166136261;
  for(let i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function waveHeights(s){
  if(waveCache.has(s.t)) return waveCache.get(s.t);
  let seed = waveSeed(s.t + "|" + s.r + "|" + (s.ms || 0)) || 2654435769;
  const rnd = ()=>{
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
    if(!seed) seed = 2654435769;
    return seed / 4294967296;
  };
  const raw = [];
  for(let i=0;i<WAVE_N;i++) raw.push(rnd());
  const ph1 = rnd()*6.283, ph2 = rnd()*6.283;
  const hs = raw.map((v,i)=>{
    const env = Math.pow(Math.sin(Math.PI*(i+0.5)/WAVE_N), .32);
    const swell = .72 + .28*Math.sin(ph1 + i/WAVE_N*5.2)*Math.sin(ph2 + i/WAVE_N*2.3);
    const sm = (raw[Math.max(0,i-1)] + v*2 + raw[Math.min(WAVE_N-1,i+1)]) / 4;
    return Math.round(Math.min(100, Math.max(16, (0.25 + sm*0.95) * env * swell * 100)));
  });
  waveCache.set(s.t, hs);
  return hs;
}
function renderWave(el, s){
  if(!el || !s) return;
  const hs = waveHeights(s);
  let html = "";
  for(let i=0;i<WAVE_N;i++){
    html += '<span class="wave-bar" style="height:' + hs[i] + '%;animation-delay:' + (-(i%8)*90) + 'ms"></span>';
  }
  el.innerHTML = html;
}
function renderWaves(s){
  renderWave($("#pWave"), s);
  renderWave($("#immWave"), s);
  setWaveProgress(0);
}
function setWaveProgress(frac){
  const f = Math.min(1, Math.max(0, frac || 0));
  ["#pWave", "#immWave"].forEach(sel=>{
    const el = $(sel); if(!el) return;
    const bars = el.children, pos = f * bars.length;
    for(let i=0;i<bars.length;i++){
      bars[i].classList.toggle("on", i < pos);
      bars[i].classList.toggle("now", f > 0 && f < 1 && i === Math.floor(pos));
    }
  });
}
function waveSeek(e){
  const deck = djOn ? djCurDeck() : audio;
  if(!deck.duration) return;
  const r = e.currentTarget.getBoundingClientRect();
  if(!r.width) return;
  const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  deck.currentTime = f * deck.duration;
  setWaveProgress(f);
  const pct = (f*100) + "%";
  $("#pBarFill").style.width = pct;
  const ib = $("#immBarFill"); if(ib) ib.style.width = pct;
}
$("#pWave").addEventListener("click", waveSeek);
$("#immWave").addEventListener("click", waveSeek);

$("#pPlay").addEventListener("click", ()=>{
  if(!state.selected){ const l=filtered(); if(l.length) togglePlay(l[0].t); return; }
  togglePlay(state.selected);
});

/* ---------- jump to the playing song (player artwork click) ---------- */
/* Clicking the spinning jacket at the left of the player scrolls the
   song list to the current song's own record: the grid card, the
   timeline row, or the shelf item, whichever the current view shows.
   The target is centred, then pulses an accent outline so the eye
   lands on it. When the song is filtered out of the current list,
   nothing scrolls and a small note above the player says so instead.
   With nothing selected the artwork click simply does nothing. */
const jumpMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
let jumpNoteTimer = null;
function showJumpNote(msg){
  const n = $("#pJumpNote"); if(!n) return;
  n.textContent = msg;
  n.hidden = false;
  n.classList.remove("show"); void n.offsetWidth; n.classList.add("show");
  clearTimeout(jumpNoteTimer);
  jumpNoteTimer = setTimeout(()=>{ n.classList.remove("show"); n.hidden = true; }, 2400);
}
function jumpToPlaying(){
  if(!state.selected) return;
  const title = state.selected;
  const root = state.view==="timeline" ? $("#timeline") : state.view==="shelf" ? $("#shelf") : state.view==="collection" ? $("#collection") : $("#grid");
  if(!root) return;
  let vinyl = null;
  root.querySelectorAll("[data-select]").forEach(el=>{ if(!vinyl && el.dataset.select === title) vinyl = el; });
  if(!vinyl){ showJumpNote("再生中の曲は、いまの絞り込みでは表示されていません"); return; }
  const target = vinyl.closest(".card, .tl-row, .shelf-item") || vinyl;
  target.scrollIntoView({ behavior: jumpMotionMq.matches ? "auto" : "smooth", block:"center", inline:"center" });
  /* Flash once the smooth scroll has (nearly) arrived; instantly
     under reduced motion, where the scroll itself is instant too. */
  setTimeout(()=>{
    target.classList.remove("jump-flash"); void target.offsetWidth;
    target.classList.add("jump-flash");
    setTimeout(()=>target.classList.remove("jump-flash"), 1700);
  }, jumpMotionMq.matches ? 60 : 480);
}
$("#pArt").addEventListener("click", jumpToPlaying);
$("#pArt").addEventListener("keydown", e=>{
  if(e.key==="Enter" || e.key===" "){ e.preventDefault(); jumpToPlaying(); }
});

/* ---------- events ---------- */
document.addEventListener("click", e=>{
  const sel = e.target.closest("[data-select]"); if(sel){ selectSong(sel.dataset.select, true); return; }
  const pl = e.target.closest("[data-play]"); if(pl){ togglePlay(pl.dataset.play); return; }
  const dt = e.target.closest("[data-detail]"); if(dt){ const s = SONGS.find(x=>x.t===dt.dataset.detail); if(s) openDetail(s); return; }
});
$("#q").addEventListener("input", e=>{ state.q = e.target.value.trim(); refresh(); });
document.querySelectorAll(".seg button[data-type]").forEach(b=>{
  b.addEventListener("click", ()=>{
    document.querySelectorAll(".seg button[data-type]").forEach(x=>x.setAttribute("aria-pressed","false"));
    b.setAttribute("aria-pressed","true"); state.type = b.dataset.type; zap(); refresh();
  });
});
$("#mvToggle").addEventListener("click", ()=>{
  state.mv = !state.mv;
  $("#mvToggle").setAttribute("aria-pressed", state.mv ? "true" : "false");
  zap();
  refresh();
});
$("#releaseSel").addEventListener("change", e=>{ state.release = e.target.value; zap(); refresh(); });
$("#sortSel").addEventListener("change", e=>{ state.sort = e.target.value; zap(); refresh(); });
document.querySelectorAll("#viewSeg button").forEach(b=>{
  b.addEventListener("click", ()=>{
    document.querySelectorAll("#viewSeg button").forEach(x=>x.setAttribute("aria-pressed","false"));
    b.setAttribute("aria-pressed","true");
    state.view = b.dataset.view;
    zap();
    renderList(filtered());
  });
});

/* CRT overlay is always on (the crt-on class is on <body> in the markup);
   there is no toggle anymore. */

/* Channel-change zap: a ~0.32s full-screen static burst plus a slight
   horizontal slip of the page, fired when the song selection changes
   and when a filter or the grid/timeline view is switched. Restarting
   it mid-burst just re-triggers the animation, so rapid repeated taps
   are safe. Never runs for reduced-motion users. */
const reduceMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
let zapTimer = 0;
function zap(){
  if(reduceMotionMq.matches) return;
  const el = document.getElementById("fxZap"); if(!el) return;
  document.body.classList.remove("fx-zapping");
  el.classList.remove("on");
  void el.offsetWidth; /* restart the CSS animations from frame 0 */
  el.style.backgroundPosition =
    (Math.random()*240).toFixed(0) + "px " + (Math.random()*240).toFixed(0) + "px";
  document.body.classList.add("fx-zapping");
  el.classList.add("on");
  clearTimeout(zapTimer);
  zapTimer = setTimeout(()=>{
    el.classList.remove("on");
    document.body.classList.remove("fx-zapping");
  }, 360);
}

/* The power-on boot overlay animates itself in pure CSS on load;
   just take it out of the DOM once it has finished. */
setTimeout(()=>{ const b = document.getElementById("fxBoot"); if(b) b.remove(); }, 1400);

function refresh(){
  const list = filtered();
  renderList(list);
  renderRing(list);
}

window.addEventListener("resize", ()=>{
  /* Crossing the phone/desktop breakpoint changes the slot count, so
     rebuild the ring; otherwise just refit the radius. */
  const want = Math.min(ringSongs.length, window.innerWidth<=560 ? 14 : 36);
  if(want && want !== slotCount){ renderRing(ringSongs); return; }
  applyRotation(false);
});

/* ---------- collapsible top area + pull cord (開閉プル紐) ---------- */
/* Pulling the mascot cord folds the header + controls row away so
   the records get the screen; pulling again brings them back. Only
   the body class flips — search / filter / selection / playback
   state all live elsewhere and are untouched. Once the fold has
   settled, the ring is refitted exactly like on a window resize. */
const pullCord = $("#pullCord"), cordTag = $("#cordTag"),
      controlsCollapsible = $("#controlsCollapsible");
let topCollapsed = false, cordSuppressClick = false;
function refitRingAfterFold(){
  const want = Math.min(ringSongs.length, window.innerWidth<=560 ? 14 : 36);
  if(want && want !== slotCount){ renderRing(ringSongs); return; }
  applyRotation(false);
}
function yankCord(){
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  pullCord.classList.remove("yank");
  void pullCord.offsetWidth;
  pullCord.classList.add("yank");
  setTimeout(()=>pullCord.classList.remove("yank"), 520);
}
function setTopCollapsed(collapsed){
  topCollapsed = collapsed;
  document.body.classList.toggle("top-collapsed", collapsed);
  pullCord.setAttribute("aria-expanded", String(!collapsed));
  pullCord.setAttribute("aria-label", collapsed ? "上のメニューを開く" : "上のメニューを閉じる");
  cordTag.textContent = collapsed ? "ひらく" : "とじる";
  yankCord();
  setTimeout(refitRingAfterFold, 480);
}
if(controlsCollapsible){
  controlsCollapsible.addEventListener("transitionend", e=>{
    if(e.propertyName === "grid-template-rows") refitRingAfterFold();
  });
}
pullCord.addEventListener("click", ()=>{
  if(cordSuppressClick){ cordSuppressClick = false; return; }
  setTopCollapsed(!topCollapsed);
});
/* Dragging the cord down (or flicking it up) pulls it too: the chain
   follows the finger, and letting go past the threshold toggles. */
(function(){
  const inner = pullCord.querySelector(".cord-inner");
  let startY = null, dy = 0;
  pullCord.addEventListener("pointerdown", e=>{
    startY = e.clientY; dy = 0;
    try{ pullCord.setPointerCapture(e.pointerId); }catch(_){ }
  });
  pullCord.addEventListener("pointermove", e=>{
    if(startY === null) return;
    dy = Math.max(-12, Math.min(56, e.clientY - startY));
    inner.style.transform = "translateY(" + dy + "px)";
  });
  const end = ()=>{
    if(startY === null) return;
    const pulled = Math.abs(dy) > 20;
    startY = null;
    inner.style.transform = "";
    if(pulled){ cordSuppressClick = true; setTopCollapsed(!topCollapsed); }
  };
  pullCord.addEventListener("pointerup", end);
  pullCord.addEventListener("pointercancel", ()=>{ startY = null; inner.style.transform = ""; });
})();

/* ---------- immersive listening mode (鑑賞モード) ---------- */
/* A full-screen listening view over the same single audio element:
   opening/closing it never touches playback, and selectSong /
   syncPlayUI / timeupdate keep its title, record, glow and progress
   in step with the normal screen (including continuous playback
   advancing to the next song while it is open). */
let immOpen = false;
function syncImmersive(){
  const s = currentSong(); if(!s) return;
  $("#immTitle").textContent = s.t;
  /* Held rarity on the big disc: gold ring for レア, holo film +
     ring for エピック, small badge only for ノーマル. */
  const iRank = heldRank(s.t);
  const iDisc = $("#immDisc");
  if(iDisc){
    iDisc.classList.toggle("rar-rare", iRank===2);
    iDisc.classList.toggle("rar-epic", iRank===3);
  }
  const iHolo = $("#immHolo"); if(iHolo) iHolo.hidden = iRank!==3;
  const iRar = $("#immRarity");
  if(iRar){ iRar.innerHTML = rarBadgeHtml(iRank); iRar.hidden = !iRank; }
  $("#immMeta").textContent = s.r + " ・ " + s.y + "年" + (fmtDur(s.ms) ? " ・ " + fmtDur(s.ms) : "") + " ・ 30秒プレビュー";
  const art = $("#immArt");
  art.dataset.hi = "1"; delete art.dataset.fb;
  art.src = artUrl(s, 1200);
  art.alt = s.r + " のジャケット";
  $("#immBg").style.backgroundImage = 'url("' + artUrl(s, 600) + '")';
  $("#immersive").style.setProperty("--tint", s.c || "#3a3a40");
  $("#immBarFill").style.width = "0%";
  setWaveProgress(audio.duration ? audio.currentTime/audio.duration : 0);
}
function openImmersive(){
  if(!state.selected){ const l = filtered(); if(l.length) selectSong(l[0].t, false); }
  if(!state.selected) return;
  syncImmersive();
  syncPlayUI();
  immOpen = true;
  $("#immersive").hidden = false;
  document.body.classList.add("imm-open");
  const c = $("#immClose"); if(c) c.focus();
}
function closeImmersive(){
  if(!immOpen) return;
  immOpen = false;
  $("#immersive").hidden = true;
  document.body.classList.remove("imm-open");
  const b = $("#pImmersive"); if(b) b.focus();
}
/* Prev/next step through the currently displayed (filtered/sorted)
   list, like continuous playback does; a paused selection just moves
   without starting playback. */
function stepSong(dir){
  const list = filtered(); if(!list.length) return;
  const i = list.findIndex(s=>s.t===state.selected);
  const n = list[(((i + dir) % list.length) + list.length) % list.length];
  selectSong(n.t, state.playing);
  const ri = ringSongs.findIndex(s=>s.t===n.t);
  if(ri>=0 && stepAngle){ rotation = -ri*stepAngle; applyRotation(false); syncPlayUI(); }
}
$("#pImmersive").addEventListener("click", openImmersive);
$("#immClose").addEventListener("click", closeImmersive);
$("#immPlay").addEventListener("click", ()=>{ if(state.selected) togglePlay(state.selected); });
$("#immPrev").addEventListener("click", ()=>stepSong(-1));
$("#immNext").addEventListener("click", ()=>stepSong(1));

