/* ---------- DJ medley mode (全曲メドレーDJモード) ---------- */
/* Two decks alternate: the primary deck carries the selected song
   and drives the progress bar / waveform, the other deck stands by
   with the next song in the currently displayed (filtered/sorted)
   list preloaded. About DJ_FADE seconds before the primary deck
   ends, the standby deck starts at volume 0; once it is actually
   playing, the selection (and with it the ring, the player, the
   floating letters, the theme colour and the waveform — everything
   selectSong/syncPlayUI already update) switches to the incoming
   song and an equal-power volume ramp crossfades the decks over
   ~2 seconds. The faded-out deck is then paused and preloaded with
   the following song, so the medley runs non-stop and loops.
   Turning DJ off mid-flight resolves any fade, then migrates the
   primary deck's song and position back onto the plain #audio
   element, so normal single-song behaviour (togglePlay, seek, the
   'ended' advance) is untouched while DJ is off — #audioB simply
   never plays. Pausing (from any control) cancels the fade and
   pauses both decks; tapping another song restarts the medley
   from that song via playPreview's DJ branch. */
const audioB = $("#audioB");
const DJ_FADE = 2; /* crossfade length, seconds */
let djOn = false;
const dj = { cur:null, out:null, fading:false, pendingFade:null, timer:null, t0:0, token:0 };
dj.cur = audio;
function djCurDeck(){ return dj.cur || audio; }
function djOtherDeck(){ return djCurDeck() === audio ? audioB : audio; }
function djAnyPlaying(){ return !djCurDeck().paused || !djOtherDeck().paused; }
function djLoadIntoPrimary(s){
  const d = djCurDeck(), o = djOtherDeck();
  if(!dj.fading && !dj.pendingFade){ try{ o.pause(); }catch(e){} }
  if(d._t !== s.t){ d.pause(); d.src = s.prev; d.load(); d._t = s.t; }
  loadedTitle = s.t;
}
function djPreloadNext(){
  if(!djOn) return;
  const list = filtered(); if(list.length < 2) return;
  const i = list.findIndex(s=>s.t===state.selected);
  if(i < 0) return;
  const next = list[(i+1)%list.length];
  const o = djOtherDeck();
  if(o._t !== next.t){ o.src = next.prev; o.load(); o._t = next.t; }
}
function djPlayCurrent(){
  const s = currentSong(); if(!s) return;
  bringSelectedToFront();
  hidePlayError();
  playAttempted = true;
  djCancelFade();
  const d = djCurDeck(), o = djOtherDeck();
  try{ o.pause(); }catch(e){}
  ensureSource(s);
  d.volume = volGain();
  let p;
  try { p = d.play(); }
  catch(e){ showPlayError("試聴を再生できませんでした。もう一度タップしてみてください。"); return; }
  if(p && typeof p.catch === "function"){
    p.catch(()=>{ showPlayError("試聴を再生できませんでした。通信環境を確認して、もう一度タップしてみてください。"); });
  }
  djPreloadNext();
}
function djPause(){
  djCancelFade();
  try{ djCurDeck().pause(); }catch(e){}
  try{ djOtherDeck().pause(); }catch(e){}
}
function djCancelFade(){
  if(dj.timer){ clearInterval(dj.timer); dj.timer = null; }
  if(dj.pendingFade){
    const pf = dj.pendingFade; dj.pendingFade = null;
    if(pf.handler) pf.inn.removeEventListener("playing", pf.handler);
    if(pf.inn !== dj.cur){ try{ pf.inn.pause(); }catch(e){} pf.inn.volume = volGain(); }
  }
  if(dj.fading){
    dj.fading = false;
    const out = dj.out; dj.out = null;
    if(out){ try{ out.pause(); }catch(e){} out.volume = volGain(); }
    if(dj.cur) dj.cur.volume = volGain();
  }
}
function djMaybeFade(deck){
  if(!djOn || dj.fading || dj.pendingFade || !state.playing) return;
  if(deck !== djCurDeck()) return;
  const d = deck.duration;
  if(!d || !isFinite(d)) return;
  if(deck.currentTime > 1 && d - deck.currentTime <= DJ_FADE + 0.3) djBeginFade();
}
function djBeginFade(){
  const list = filtered(); if(list.length < 2) return;
  const i = list.findIndex(s=>s.t===state.selected);
  if(i < 0) return;
  const next = list[(i+1)%list.length];
  const out = djCurDeck(), inn = djOtherDeck();
  if(inn._t !== next.t){ inn.src = next.prev; inn.load(); inn._t = next.t; }
  try{ inn.currentTime = 0; }catch(e){}
  inn.volume = 0;
  const token = ++dj.token;
  const pf = { out:out, inn:inn, next:next, token:token, handler:null };
  pf.handler = ()=>{
    if(!dj.pendingFade || dj.pendingFade.token !== token) return;
    djActivateFade();
  };
  dj.pendingFade = pf;
  inn.addEventListener("playing", pf.handler, { once:true });
  let p;
  try { p = inn.play(); }
  catch(e){ if(dj.pendingFade === pf) dj.pendingFade = null; return; }
  if(p && typeof p.catch === "function"){
    p.catch(()=>{ if(dj.pendingFade === pf) dj.pendingFade = null; });
  }
}
function djActivateFade(){
  const pf = dj.pendingFade; if(!pf) return;
  dj.pendingFade = null;
  const out = pf.out, inn = pf.inn, next = pf.next;
  dj.cur = inn;
  dj.fading = true;
  dj.out = out;
  dj.t0 = performance.now();
  /* Pre-mark the incoming song as loaded so selectSong's
     ensureSource() stays a no-op and neither deck is disturbed. */
  loadedTitle = next.t;
  selectSong(next.t, false);
  const ri = ringSongs.findIndex(s=>s.t===next.t);
  if(ri>=0 && stepAngle){ rotation = -ri*stepAngle; applyRotation(false); syncPlayUI(); }
  if(dj.timer) clearInterval(dj.timer);
  dj.timer = setInterval(djFadeTick, 50);
  djFadeTick();
}
function djFadeTick(){
  if(!dj.fading) return;
  const f = Math.min(1, (performance.now() - dj.t0) / (DJ_FADE*1000));
  const out = dj.out, inn = dj.cur;
  /* The user's level multiplies the equal-power fade factor, so a
     fade keeps its shape at any volume (see 音量調節 below). */
  if(inn) inn.volume = Math.sin(f * Math.PI/2) * volGain();
  if(out) out.volume = Math.cos(f * Math.PI/2) * volGain();
  if(f >= 1){
    if(dj.timer){ clearInterval(dj.timer); dj.timer = null; }
    dj.fading = false; dj.out = null;
    if(out){ out.pause(); out.volume = volGain(); }
    if(inn) inn.volume = volGain();
    djPreloadNext();
  }
}
function onDeckEnded(el){
  if(djOn && djCurDeck() !== el){
    /* An outgoing crossfade tail reached its own end: only the
       shared play state needs resyncing if nothing is playing. */
    if(audio.paused && audioB.paused){ state.playing = false; syncPlayUI(); }
    return;
  }
  $("#pBarFill").style.width="0%";
  setWaveProgress(0);
  playNextInList();
}
audioB.addEventListener("play", ()=>{ state.playing=true; syncPlayUI(); });
audioB.addEventListener("playing", ()=>{ state.playing=true; hidePlayError(); syncPlayUI(); });
audioB.addEventListener("pause", ()=>{ if(djOn && !audio.paused) return; state.playing=false; syncPlayUI(); });
audioB.addEventListener("timeupdate", ()=>{
  if(!djOn || djCurDeck() !== audioB) return;
  updateProgress(audioB);
  djMaybeFade(audioB);
});
audioB.addEventListener("ended", ()=>onDeckEnded(audioB));
function updateDjUI(){
  const b = $("#pDj");
  if(b){ b.setAttribute("aria-pressed", djOn ? "true" : "false"); b.classList.toggle("on", djOn); }
  const tag = $("#pDjTag"); if(tag) tag.hidden = !djOn;
  $("#player").classList.toggle("dj-on", djOn);
}
function djDisable(){
  djOn = false;
  djCancelFade();
  const cur = dj.cur;
  if(cur && cur !== audio){
    /* Hand the primary deck's song and position back to #audio so
       the normal single-deck controls take over seamlessly. */
    const s = currentSong();
    const wasPlaying = !cur.paused;
    const t = cur.currentTime || 0;
    cur.pause(); cur.volume = volGain();
    if(s){
      audio.pause();
      audio.src = s.prev; audio.load(); audio._t = s.t; loadedTitle = s.t;
      const seek = ()=>{ try{ audio.currentTime = t; }catch(e){} };
      if(audio.readyState >= 1) seek(); else audio.addEventListener("loadedmetadata", seek, { once:true });
      audio.volume = volGain();
      if(wasPlaying){ const p = audio.play(); if(p && p.catch) p.catch(()=>{}); }
    }
  } else if(audio){ audio.volume = volGain(); }
  dj.cur = audio;
  updateDjUI();
}
$("#pDj").addEventListener("click", ()=>{
  if(djOn){ djDisable(); return; }
  djOn = true;
  if(!dj.cur) dj.cur = audio;
  updateDjUI();
  if(!state.selected){ const l = filtered(); if(l.length) selectSong(l[0].t, false); }
  if(!state.selected) return;
  if(djAnyPlaying()){ djPreloadNext(); } else { playPreview(); }
});

