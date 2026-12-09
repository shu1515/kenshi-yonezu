/* ---------- intro quiz (Spotifyイントロクイズ) ---------- */
/* A real-intro quiz on the user's own Spotify Premium account:
   Authorization Code + PKCE login (the Client ID is pasted by the
   user into the settings panel — nothing is baked into the page),
   the Web Playback SDK as the in-browser player, and the Web API
   to start each track at position 0. The intro length is counted
   from the moment playback actually starts (player_state_changed /
   getCurrentState polling), never from the API call, so network
   latency cannot eat into the 5s / 2s / 0.5s. Track IDs are found
   through the Search API after login and cached in localStorage.
   While a question is open the page shows no title and no jacket:
   the quiz never touches state.selected, so the player bar behind
   the modal cannot give the answer away either. */
const SP_SCOPE = "streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state";
const QUIZ_DIFFS = { easy:{ label:"かんたん", sec:5 }, normal:{ label:"ふつう", sec:2 }, hard:{ label:"むずかしい", sec:1 } };
const QUIZ_HARD_UNLOCK_STREAK = 10;
let quizBest = { easy:0, normal:0, hard:0 };
try{
  const rawB = storage.get(LS_QUIZ_BEST);
  if(rawB){ const o = JSON.parse(rawB); if(o) ["easy","normal","hard"].forEach(k=>{ if(typeof o[k] === "number" && isFinite(o[k])) quizBest[k] = Math.max(0, Math.floor(o[k])); }); }
}catch(e){ /* storage blocked: bests live for this session only */ }
function saveQuizBest(){ storage.setJSON(LS_QUIZ_BEST, quizBest); }
let quizHardUnlocked = storage.getJSON(LS_QUIZ_UNLOCK, {}).hard === true || quizBest.normal >= QUIZ_HARD_UNLOCK_STREAK;
function refreshQuizDiffUI(){
  const hardBtn = document.querySelector('#quizDiff [data-diff="hard"]');
  if(hardBtn) hardBtn.hidden = !quizHardUnlocked;
  const note = $("#quizLockNote");
  if(note) note.hidden = quizHardUnlocked;
  if(!quizHardUnlocked && quiz.diff === "hard"){
    quiz.diff = "easy";
    document.querySelectorAll("#quizDiff [data-diff]").forEach(x=>x.setAttribute("aria-pressed", x.getAttribute("data-diff") === "easy" ? "true" : "false"));
  }
}
function quizUnlockHard(){
  quizHardUnlocked = true;
  storage.setJSON(LS_QUIZ_UNLOCK, { hard:true });
  refreshQuizDiffUI();
  const fx = $("#quizUnlockFx");
  if(fx){
    fx.hidden = false;
    fx.classList.remove("show");
    void fx.offsetWidth;
    fx.classList.add("show");
    setTimeout(()=>{ fx.hidden = true; fx.classList.remove("show"); }, 2800);
  }
}
function spClientId(){ return (storage.get(LS_SP_CLIENT) || "").trim(); }
function spSaveClientId(v){ if(v) storage.set(LS_SP_CLIENT, v); else storage.remove(LS_SP_CLIENT); }
function spTokens(){ const raw = storage.get(LS_SP_TOKENS); if(!raw) return null; try{ const o = JSON.parse(raw); return (o && o.a) ? o : null; }catch(e){ return null; } }
function spSaveTokens(t){ if(t) storage.setJSON(LS_SP_TOKENS, t); else storage.remove(LS_SP_TOKENS); }
function spRedirectUri(){ return location.origin + location.pathname; }
function spTrackCache(){ return storage.getJSON(LS_SP_TRACKS, {}); }
function spSaveTrackCache(c){ storage.setJSON(LS_SP_TRACKS, c); }

/* ----- PKCE login ----- */
function spRandomStr(len){
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for(let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
  return out;
}
async function spChallengeOf(verifier){
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const bytes = new Uint8Array(digest);
  let bin = "";
  bytes.forEach(b=>{ bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function spLogin(){
  const cid = spClientId();
  if(!cid){ quizShowError("先にClient IDを保存してください。"); const st = $("#quizSettings"); if(st) st.open = true; return; }
  const verifier = spRandomStr(64), st = spRandomStr(16);
  storage.session.setJSON(LS_SP_PKCE, { v:verifier, s:st });
  const challenge = await spChallengeOf(verifier);
  const params = new URLSearchParams({ client_id:cid, response_type:"code", redirect_uri:spRedirectUri(), scope:SP_SCOPE, state:st, code_challenge_method:"S256", code_challenge:challenge });
  location.href = "https://accounts.spotify.com/authorize?" + params.toString();
}
async function spTokenRequest(body){
  const res = await fetch("https://accounts.spotify.com/api/token", { method:"POST", headers:{ "Content-Type":"application/x-www-form-urlencoded" }, body:body.toString() });
  const j = await res.json().catch(()=>null);
  if(!res.ok || !j || !j.access_token) throw new Error((j && j.error) || ("http_" + res.status));
  return j;
}
async function spExchangeCode(code){
  let pkce = null;
  pkce = storage.session.getJSON(LS_SP_PKCE, null); storage.session.remove(LS_SP_PKCE);
  const body = new URLSearchParams({ client_id:spClientId(), grant_type:"authorization_code", code:code, redirect_uri:spRedirectUri(), code_verifier:pkce ? pkce.v : "" });
  const j = await spTokenRequest(body);
  spSaveTokens({ a:j.access_token, r:j.refresh_token || "", e:Date.now() + (j.expires_in || 3600) * 1000 });
}
async function spGetToken(){
  const t = spTokens(); if(!t) return null;
  if(t.e && Date.now() < t.e - 30000) return t.a;
  if(!t.r) return t.a || null;
  try{
    const body = new URLSearchParams({ client_id:spClientId(), grant_type:"refresh_token", refresh_token:t.r });
    const j = await spTokenRequest(body);
    spSaveTokens({ a:j.access_token, r:j.refresh_token || t.r, e:Date.now() + (j.expires_in || 3600) * 1000 });
    return j.access_token;
  }catch(e){ spSaveTokens(null); return null; }
}

/* ----- Web Playback SDK ----- */
let spPlayer = null, spDeviceId = null, spReadyPromise = null, spReadyResolve = null, spInitPromise = null, spPlayWaiter = null;
/* The Web Playback SDK does not run in mobile browsers (Spotify supports
   desktop browsers only), so on phones the quiz instead remote-controls
   the Spotify app on the same phone via Spotify Connect (Web API). */
const spIsMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");
let spAppDeviceId = null;
const spSleep = ms => new Promise(r=>setTimeout(r, ms));
async function spFetchDevices(token){
  try{
    const res = await fetch("https://api.spotify.com/v1/me/player/devices", { headers:{ Authorization:"Bearer " + token } });
    if(!res.ok) return [];
    const j = await res.json();
    return (j && j.devices) || [];
  }catch(e){ return []; }
}
async function spFindAppDevice(token){
  const devices = await spFetchDevices(token);
  if(!devices.length) return null;
  const pick = devices.find(d=>d.type === "Smartphone" && d.is_active)
    || devices.find(d=>d.type === "Smartphone")
    || devices.find(d=>d.is_active)
    || devices[0];
  spAppDeviceId = pick.id;
  return pick;
}
async function spPauseApp(){
  const token = await spGetToken();
  if(!token) return;
  try{
    await fetch("https://api.spotify.com/v1/me/player/pause" + (spAppDeviceId ? "?device_id=" + encodeURIComponent(spAppDeviceId) : ""), {
      method:"PUT", headers:{ Authorization:"Bearer " + token }
    });
  }catch(e){}
}
/* Keep-alive: while the user is answering, keep the Spotify app playing a
   silent track at volume 0 on repeat, so iOS does not suspend the app and
   it stays in the Connect device list. Safety: the silent track is only
   started after the volume is confirmed to be 0; otherwise we pause. */
let spSilentId = null;
async function spResolveSilentId(token){
  if(spSilentId) return spSilentId;
  try{
    const res = await fetch("https://api.spotify.com/v1/search?type=track&limit=20&q=" + encodeURIComponent("silence"), {
      headers:{ Authorization:"Bearer " + token }
    });
    if(!res.ok) return null;
    const j = await res.json();
    const items = (j && j.tracks && j.tracks.items) || [];
    /* Strict: the track name must *start* with silence/silent (a genuinely
       silent track), not merely contain the word (e.g. a normal song). */
    const named = items.filter(t=>/^(silence|silent)/i.test((t.name || "").trim()) && (t.duration_ms || 0) >= 20000);
    let best = null;
    named.forEach(t=>{ if(!best || (t.duration_ms || 0) > (best.duration_ms || 0)) best = t; });
    if(best) spSilentId = best.id;
    return spSilentId;
  }catch(e){ return null; }
}
function spKeepAliveNote(text){
  if(quiz.phase !== "answering") return;
  const el = $("#quizPStat");
  if(el) el.textContent = "止まりました！曲名を入力して回答してください（" + text + "）";
}
async function spSetAppVolume(token, pct){
  try{
    await fetch("https://api.spotify.com/v1/me/player/volume?volume_percent=" + pct + (spAppDeviceId ? "&device_id=" + encodeURIComponent(spAppDeviceId) : ""), {
      method:"PUT", headers:{ Authorization:"Bearer " + token }
    });
  }catch(e){}
}
async function spSetAppRepeat(token, state){
  try{
    await fetch("https://api.spotify.com/v1/me/player/repeat?state=" + state + (spAppDeviceId ? "&device_id=" + encodeURIComponent(spAppDeviceId) : ""), {
      method:"PUT", headers:{ Authorization:"Bearer " + token }
    });
  }catch(e){}
}
async function spKeepAlive(){
  const token = await spGetToken();
  if(!token || !spAppDeviceId){ spKeepAliveNote("接続維持：デバイス不明のため停止"); return; }
  await spSetAppVolume(token, 0);
  await spSleep(250);
  /* iOS devices report volume_percent as null (not controllable via API),
     so: a *numbered* volume that is not 0 aborts (real risk of audible
     sound), while null proceeds with the strict silent-track pick. */
  let volState = null;
  try{
    const stRes = await fetch("https://api.spotify.com/v1/me/player", { headers:{ Authorization:"Bearer " + token } });
    if(stRes.ok && stRes.status !== 204){
      const st = await stRes.json();
      if(st && st.device && typeof st.device.volume_percent === "number") volState = st.device.volume_percent;
    }
  }catch(e){}
  if(volState !== null && volState !== 0){ spPauseApp(); spKeepAliveNote("接続維持：音量を0にできず停止"); return; }
  const silentId = await spResolveSilentId(token);
  if(!silentId){ spPauseApp(); spKeepAliveNote("接続維持：無音トラックが見つからず停止"); return; }
  const st = await spTryPlayApp(token, spAppDeviceId, silentId);
  if(st === 200 || st === 202 || st === 204){ spSetAppRepeat(token, "track"); spKeepAliveNote("接続維持中：無音再生で待機しています"); }
  else { spPauseApp(); spKeepAliveNote("接続維持：無音再生を開始できず停止"); }
}
async function spTryPlayApp(token, deviceId, trackId){
  try{
    const res = await fetch("https://api.spotify.com/v1/me/player/play?device_id=" + encodeURIComponent(deviceId), {
      method:"PUT",
      headers:{ Authorization:"Bearer " + token, "Content-Type":"application/json" },
      body:JSON.stringify({ uris:["spotify:track:" + trackId], position_ms:0 })
    });
    return res.status;
  }catch(e){ return 0; }
}
async function spPlayIntroApp(trackId, seconds){
  const token = await spGetToken();
  if(!token) throw new Error("not_logged_in");
  if(spAppDeviceId){
    /* Leaving keep-alive: stop the silent loop and restore volume. */
    spSetAppRepeat(token, "off");
    const pct = Math.round((typeof volGain === "function" ? volGain() : 1) * 100);
    spSetAppVolume(token, Math.max(0, Math.min(100, pct)));
  }
  /* The phone drops out of the Connect device list while the Spotify app
     sits in the background (e.g. while the user types an answer), so:
     1) try the listed device, 2) try the last known device id directly
     (a play call can wake it), 3) keep re-discovering for a while before
     giving up — the app usually re-registers within seconds. */
  let status = 0;
  const device = await spFindAppDevice(token);
  if(device) status = await spTryPlayApp(token, device.id, trackId);
  if(status === 404 || !device){
    if(spAppDeviceId && (!device || spAppDeviceId !== device.id)){
      status = await spTryPlayApp(token, spAppDeviceId, trackId);
      if(status === 404){
        /* Transfer playback to the known device first — this can wake an
           app that has dropped out of the device list — then retry. */
        try{
          await fetch("https://api.spotify.com/v1/me/player", {
            method:"PUT",
            headers:{ Authorization:"Bearer " + token, "Content-Type":"application/json" },
            body:JSON.stringify({ device_ids:[spAppDeviceId], play:true })
          });
          await spSleep(1200);
          status = await spTryPlayApp(token, spAppDeviceId, trackId);
        }catch(e){}
      }
    }
    if(!(status === 200 || status === 202 || status === 204) && (status === 404 || !device)){
      const pstat = $("#quizPStat");
      if(pstat) pstat.textContent = "Spotifyアプリを探しています… 見つからない場合は下のボタンからアプリを開いてください";
      const openBtn = $("#quizOpenAppPlay");
      if(openBtn) openBtn.hidden = false;
      let found = null;
      for(let i = 0; i < 20 && !found; i++){
        await spSleep(1500);
        found = await spFindAppDevice(token);
      }
      if(!found) throw new Error("no_app");
      status = await spTryPlayApp(token, found.id, trackId);
    }
  }
  if(status === 403) throw new Error("premium");
  if(status === 401) throw new Error("auth");
  if(status === 404) throw new Error("no_app");
  if(status !== 0 && status !== 200 && status !== 202 && status !== 204) throw new Error("http_" + status);
  /* Wait until the app is actually playing this track, then pause after
     the remaining intro length (progress-compensated for poll latency). */
  let remainMs = Math.round(seconds * 1000);
  const deadline = Date.now() + 12000;
  let startedOk = false;
  while(Date.now() < deadline){
    try{
      const stRes = await fetch("https://api.spotify.com/v1/me/player", { headers:{ Authorization:"Bearer " + token } });
      if(stRes.ok && stRes.status !== 204){
        const st = await stRes.json();
        if(st && st.is_playing && st.item && st.item.id === trackId){
          remainMs = Math.max(0, Math.round(seconds * 1000) - (st.progress_ms || 0));
          startedOk = true;
          break;
        }
      }
    }catch(e){}
    await spSleep(350);
  }
  if(!startedOk) throw new Error("start_timeout");
  clearTimeout(quizPauseTimer);
  quizPauseTimer = setTimeout(()=>{
    quizPauseTimer = null;
    spKeepAlive();
    quizOnIntroEnd();
  }, remainMs);
}
async function spStopApp(){
  const token = await spGetToken();
  if(token) await spSetAppRepeat(token, "off");
  spPauseApp();
}
function spWaitReady(){
  if(spDeviceId) return Promise.resolve(spDeviceId);
  if(!spReadyPromise) spReadyPromise = new Promise(res=>{ spReadyResolve = res; });
  return Promise.race([ spReadyPromise, new Promise((_, rej)=>setTimeout(()=>rej(new Error("ready_timeout")), 15000)) ]);
}
function spEnsurePlayer(){
  if(spPlayer) return Promise.resolve();
  if(spInitPromise) return spInitPromise;
  spInitPromise = new Promise((resolve, reject)=>{
    let settled = false;
    const fail = msg => { if(!settled){ settled = true; spInitPromise = null; reject(new Error(msg)); } };
    window.onSpotifyWebPlaybackSDKReady = ()=>{
      try{
        const player = new Spotify.Player({
          name:"イントロクイズ（米津玄師 全曲サイト）",
          volume:volGain(),
          getOAuthToken: cb => { spGetToken().then(tok=>{ if(tok) cb(tok); }).catch(()=>{}); }
        });
        spPlayer = player;
        player.addListener("ready", ({ device_id })=>{
          spDeviceId = device_id;
          try{ player.setVolume(volGain()); }catch(e){}
          if(spReadyResolve){ spReadyResolve(device_id); spReadyResolve = null; }
          if(!$("#quizModal").hidden) refreshQuizSetup();
        });
        player.addListener("not_ready", ({ device_id })=>{
          if(spDeviceId === device_id){ spDeviceId = null; spReadyPromise = null; }
          if(!$("#quizModal").hidden) refreshQuizSetup();
        });
        player.addListener("initialization_error", ({ message })=>{ quizShowError("Spotifyプレイヤーを初期化できませんでした。" + (message ? "（" + message + "）" : "")); });
        player.addListener("authentication_error", ({ message })=>{ quizShowError("Spotifyの認証が切れました。いったん接続を解除して、ログインし直してください。" + (message ? "（" + message + "）" : "")); });
        player.addListener("account_error", ({ message })=>{ quizShowError("このSpotifyアカウントでは再生できません。Web PlaybackにはSpotify Premiumが必要です。" + (message ? "（" + message + "）" : "")); });
        player.addListener("playback_error", ({ message })=>{ quizShowError("Spotifyの再生でエラーが発生しました。" + (message ? "（" + message + "）" : "")); });
        player.addListener("player_state_changed", spOnStateChanged);
        player.connect();
        settled = true;
        resolve();
      }catch(e){ fail("player_create_failed"); }
    };
    const sc = document.createElement("script");
    sc.src = "https://sdk.scdn.co/spotify-player.js";
    sc.async = true;
    sc.onerror = ()=>fail("sdk_load_failed");
    document.head.appendChild(sc);
    setTimeout(()=>{ if(!spPlayer) fail("sdk_timeout"); }, 15000);
  });
  return spInitPromise;
}
function spOnStateChanged(st){
  if(!st || !spPlayWaiter) return;
  const cur = st.track_window && st.track_window.current_track;
  if(!st.paused && cur && cur.id === spPlayWaiter.trackId){
    const w = spPlayWaiter; spPlayWaiter = null;
    clearTimeout(w.timer); if(w.poll) clearInterval(w.poll);
    w.resolve();
  }
}
function spCancelWaiter(err){
  if(!spPlayWaiter) return;
  const w = spPlayWaiter; spPlayWaiter = null;
  clearTimeout(w.timer); if(w.poll) clearInterval(w.poll);
  if(err) w.reject(err);
}
/* Start the track at 0 on the SDK device, then pause exactly
   `seconds` after playback is *observed* to have started. */
async function spPlayIntro(trackId, seconds){
  if(spIsMobile) return spPlayIntroApp(trackId, seconds);
  const token = await spGetToken();
  if(!token) throw new Error("not_logged_in");
  await spEnsurePlayer();
  const deviceId = await spWaitReady();
  try{ spPlayer.setVolume(volGain()); }catch(e){}
  spCancelWaiter(new Error("superseded"));
  const started = new Promise((resolve, reject)=>{
    const w = { trackId:trackId, resolve:resolve, reject:reject, timer:null, poll:null };
    w.timer = setTimeout(()=>{ if(spPlayWaiter === w){ spPlayWaiter = null; clearInterval(w.poll); reject(new Error("start_timeout")); } }, 10000);
    w.poll = setInterval(async ()=>{ try{ const st = await spPlayer.getCurrentState(); if(st) spOnStateChanged(st); }catch(e){} }, 300);
    spPlayWaiter = w;
  });
  started.catch(()=>{});
  let res;
  try{
    res = await fetch("https://api.spotify.com/v1/me/player/play?device_id=" + encodeURIComponent(deviceId), {
      method:"PUT",
      headers:{ Authorization:"Bearer " + token, "Content-Type":"application/json" },
      body:JSON.stringify({ uris:["spotify:track:" + trackId], position_ms:0 })
    });
  }catch(e){ spCancelWaiter(); throw new Error("network"); }
  if(res.status === 403){ spCancelWaiter(); throw new Error("premium"); }
  if(res.status === 404){ spCancelWaiter(); throw new Error("no_device"); }
  if(res.status === 401){ spCancelWaiter(); throw new Error("auth"); }
  if(!res.ok && res.status !== 204){ spCancelWaiter(); throw new Error("http_" + res.status); }
  await started;
  clearTimeout(quizPauseTimer);
  quizPauseTimer = setTimeout(()=>{
    quizPauseTimer = null;
    if(spPlayer){ try{ spPlayer.pause(); }catch(e){} }
    quizOnIntroEnd();
  }, Math.round(seconds * 1000));
}

/* ----- track lookup (Search API, cached) ----- */
async function spResolveTrack(song){
  const cache = spTrackCache();
  if(Object.prototype.hasOwnProperty.call(cache, song.t)) return cache[song.t];
  const token = await spGetToken(); if(!token) return null;
  const queries = [ song.t + " 米津玄師" ];
  if(song.r && song.r !== song.t) queries.push(song.t + " " + song.r);
  for(const q of queries){
    let res;
    try{
      res = await fetch("https://api.spotify.com/v1/search?q=" + encodeURIComponent(q) + "&type=track&market=JP&limit=10", { headers:{ Authorization:"Bearer " + token } });
    }catch(e){ return null; }
    if(res.status === 429) return null; /* rate limited: do not cache a miss */
    if(!res.ok) continue;
    const j = await res.json().catch(()=>null);
    const items = (j && j.tracks && j.tracks.items) || [];
    const mine = items.filter(it => (it.artists || []).some(a => /米津玄師|Kenshi\s*Yonezu/i.test(a.name || "")));
    const pick = mine.find(it => quizNormalize(it.name) === quizNormalize(song.t)) || mine[0] || null;
    if(pick){
      const val = { id:pick.id, url:(pick.external_urls && pick.external_urls.spotify) || ("https://open.spotify.com/track/" + pick.id) };
      cache[song.t] = val; spSaveTrackCache(cache);
      return val;
    }
  }
  cache[song.t] = null; spSaveTrackCache(cache);
  return null;
}

/* ----- quiz flow ----- */
const quiz = { diff:"easy", running:false, streak:0, used:new Set(), current:null, phase:"idle" };
let quizPauseTimer = null, quizComposing = false, spAuthNotice = "";
/* Lenient judging: width (NFKC), case, spaces and every symbol are
   ignored — only letters and numbers decide. */
function quizNormalize(str){ return String(str || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); }
function quizShowError(msg){
  const el = $("#quizError"); if(!el) return;
  if(msg){ el.textContent = msg; el.hidden = false; }
  else { el.hidden = true; el.textContent = ""; }
}
function quizBestMax(){ return Math.max(quizBest.easy, quizBest.normal, quizBest.hard); }
function refreshQuizBestUI(){
  const b = $("#pQuizBest"), m = quizBestMax();
  if(b){ b.textContent = m > 0 ? "ベスト" + m : ""; b.hidden = m <= 0; }
  document.querySelectorAll("[data-best]").forEach(el=>{
    const v = quizBest[el.getAttribute("data-best")] || 0;
    el.textContent = v > 0 ? "ベスト " + v + "問" : "ベスト ―";
  });
  refreshQuizDiffUI();
}
function refreshQuizSetup(){
  const cid = spClientId(), tok = spTokens();
  const conn = $("#quizConn"), login = $("#quizLogin"), logout = $("#quizLogout"), start = $("#quizStart");
  $("#quizPool").textContent = "出題範囲：いまの絞り込み " + filtered().length + "曲（Spotifyで見つからない曲は出題されません）";
  if(!cid){
    conn.textContent = "Spotifyで本物のイントロを再生するには、まず下の「Spotify接続の設定」でClient IDを保存してください。";
    login.hidden = true; logout.hidden = true; start.disabled = true;
    $("#quizSettings").open = true;
    return;
  }
  if(!tok){
    conn.textContent = "Client IDは保存済みです。Spotify Premiumのアカウントでログインしてください。";
    login.hidden = false; logout.hidden = true; start.disabled = true;
    return;
  }
  login.hidden = true; logout.hidden = false;
  if(spIsMobile){
    conn.textContent = "スマホではSpotifyアプリで再生します。Spotifyアプリを起動して、同じアカウントでログインしておいてください（Premiumが必要です）。";
    start.disabled = false;
    const oa = $("#quizOpenApp");
    if(oa) oa.hidden = false;
  } else if(spDeviceId){
    conn.textContent = "Spotifyに接続できています。難易度を選んでスタート！";
    start.disabled = false;
  } else {
    conn.textContent = "Spotifyにログイン済みです。プレイヤーを準備しています…";
    start.disabled = true;
    spEnsurePlayer().catch(()=>{ conn.textContent = "Spotifyプレイヤーを読み込めませんでした。通信環境を確認して、クイズを開き直してください。"; });
  }
}
function quizShowSetup(){ $("#quizSetup").hidden = false; $("#quizPlay").hidden = true; }
function quizShowPlay(){ $("#quizSetup").hidden = true; $("#quizPlay").hidden = false; }
function quizStopPlayback(){
  clearTimeout(quizPauseTimer); quizPauseTimer = null;
  spCancelWaiter();
  if(spPlayer){ try{ spPlayer.pause(); }catch(e){} }
  if(spIsMobile && spAppDeviceId) spStopApp();
}
function quizStopSiteAudio(){
  if(djOn) djDisable();
  try{ audio.pause(); }catch(e){}
  try{ audioB.pause(); }catch(e){}
  state.playing = false;
  syncPlayUI();
}
function openQuiz(){
  $("#quizModal").hidden = false;
  if(spAuthNotice){ quizShowError(spAuthNotice); spAuthNotice = ""; } else quizShowError("");
  $("#quizClientId").value = spClientId();
  $("#quizRedirectUri").value = spRedirectUri();
  quizShowSetup();
  refreshQuizBestUI();
  refreshQuizSetup();
}
function closeQuiz(){
  const m = $("#quizModal");
  if(!m || m.hidden) return;
  quizStopPlayback();
  quiz.running = false; quiz.phase = "idle";
  m.hidden = true;
}
async function quizStartRun(){
  quizShowError("");
  quizStopSiteAudio();
  quiz.streak = 0;
  quiz.used = new Set();
  quiz.running = true;
  quizShowPlay();
  await quizNextQuestion();
}
function setQuizFormEnabled(on){
  $("#quizInput").disabled = !on;
  $("#quizSubmit").disabled = !on;
}
async function quizNextQuestion(){
  if(!quiz.running) return;
  quiz.phase = "loading";
  quiz.current = null;
  const d = QUIZ_DIFFS[quiz.diff];
  $("#quizResult").hidden = true;
  $("#quizQMeta").textContent = "第" + (quiz.used.size + 1) + "問 ・ " + d.label + "（" + d.sec + "秒）・ 連続正解 " + quiz.streak;
  $("#quizPStat").textContent = "曲を探しています…";
  $("#quizDisc").classList.remove("playing");
  $("#quizInput").value = "";
  setQuizFormEnabled(false);
  $("#quizReplay").disabled = true;
  const pool = filtered().filter(s => !quiz.used.has(s.t));
  if(!pool.length){ quizEndRun("出題できる曲をすべて出し切りました！"); return; }
  for(let i = pool.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
  let found = null;
  const tries = Math.min(pool.length, 8);
  for(let i = 0; i < tries; i++){
    const tr = await spResolveTrack(pool[i]);
    if(!quiz.running) return;
    if(tr){ found = { song:pool[i], track:tr }; break; }
  }
  if(!found){
    quiz.running = false; quiz.phase = "idle";
    quizShowError("Spotifyで再生できる曲が見つかりませんでした。絞り込みを変えて、もう一度お試しください。");
    quizShowSetup();
    refreshQuizSetup();
    return;
  }
  quiz.used.add(found.song.t);
  quiz.current = found;
  $("#quizQMeta").textContent = "第" + quiz.used.size + "問 ・ " + d.label + "（" + d.sec + "秒）・ 連続正解 " + quiz.streak;
  await quizPlayCurrentIntro();
}
async function quizPlayCurrentIntro(){
  if(!quiz.current) return;
  quiz.phase = "playing";
  quizShowError("");
  const oap = $("#quizOpenAppPlay");
  if(oap) oap.hidden = true;
  $("#quizResult").hidden = true;
  $("#quizPStat").textContent = "♪ イントロ再生中… 耳をすませて！";
  $("#quizDisc").classList.add("playing");
  setQuizFormEnabled(false);
  $("#quizReplay").disabled = true;
  try{
    await spPlayIntro(quiz.current.track.id, QUIZ_DIFFS[quiz.diff].sec);
  }catch(e){
    $("#quizDisc").classList.remove("playing");
    const msg = e && e.message;
    if(msg === "premium") quizShowError("再生が拒否されました（403）。Spotify Premiumのアカウントでログインしているか確認してください。");
    else if(msg === "no_device") quizShowError("Spotifyプレイヤーが見つかりませんでした。少し待ってから「もう一度聞く」を押してください。");
    else if(msg === "no_app") quizShowError("Spotifyアプリが見つかりませんでした。スマホでSpotifyアプリを起動して、同じアカウントでログインしてから「もう一度聞く」を押してください。");
    else if(msg === "auth" || msg === "not_logged_in") quizShowError("ログインの有効期限が切れています。いったん閉じて、ログインし直してください。");
    else if(msg === "start_timeout") quizShowError("再生が始まりませんでした。通信環境を確認して「もう一度聞く」を押してください。");
    else quizShowError("再生できませんでした。通信環境を確認して「もう一度聞く」を押してください。");
    $("#quizPStat").textContent = "再生できませんでした";
    $("#quizReplay").disabled = false;
    quiz.phase = "error";
  }
}
function quizOnIntroEnd(){
  if(!quiz.running || quiz.phase !== "playing") return;
  quiz.phase = "answering";
  $("#quizDisc").classList.remove("playing");
  $("#quizPStat").textContent = "止まりました！曲名を入力して回答してください";
  setQuizFormEnabled(true);
  $("#quizReplay").disabled = false;
  const inp = $("#quizInput");
  if(inp) inp.focus();
}
/* Correct / wrong jingles, synthesized with WebAudio (no audio assets,
   dot-game style square waves). Site mute is respected. */
let quizAudioCtx = null;
function quizSfx(ok){
  try{
    if(typeof volMuted !== "undefined" && volMuted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    if(!quizAudioCtx) quizAudioCtx = new AC();
    const ctx = quizAudioCtx;
    if(ctx.state === "suspended") ctx.resume();
    const t0 = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    const tone = (freq, at, dur, type)=>{
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(1, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(master);
      o.start(at); o.stop(at + dur + 0.05);
    };
    if(ok){
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i)=>tone(f, t0 + i * 0.07, 0.16, "square"));
    } else {
      tone(196, t0, 0.18, "sawtooth");
      tone(147, t0 + 0.16, 0.3, "sawtooth");
    }
  }catch(e){}
}
function quizSubmitAnswer(){
  if(quiz.phase !== "answering" || !quiz.current) return;
  const guess = quizNormalize($("#quizInput").value);
  const answer = quizNormalize(quiz.current.song.t);
  quiz.phase = "revealed";
  setQuizFormEnabled(false);
  $("#quizReplay").disabled = true;
  $("#quizResult").hidden = false;
  $("#quizAnswerTitle").textContent = "「" + quiz.current.song.t + "」";
  $("#quizSpotifyLink").href = quiz.current.track.url;
  const verdict = $("#quizVerdict");
  if(guess && guess === answer){
    quiz.streak++;
    let newBest = false;
    if(quiz.streak > quizBest[quiz.diff]){ quizBest[quiz.diff] = quiz.streak; saveQuizBest(); newBest = true; }
    refreshQuizBestUI();
    if(quiz.diff === "normal" && quiz.streak >= QUIZ_HARD_UNLOCK_STREAK && !quizHardUnlocked) quizUnlockHard();
    quizSfx(true);
    verdict.textContent = "正解！ " + quiz.streak + "問連続正解" + (newBest ? "（ベスト記録更新！）" : "");
    verdict.className = "quiz-verdict ok";
    $("#quizRunEnd").textContent = "";
    $("#quizNext").hidden = false;
    $("#quizRetry").hidden = true;
    $("#quizBackSetup").hidden = true;
    $("#quizPStat").textContent = "";
  } else {
    quizSfx(false);
    verdict.textContent = "残念…不正解";
    verdict.className = "quiz-verdict";
    $("#quizRunEnd").textContent = "記録は " + quiz.streak + "問連続正解 でした（" + QUIZ_DIFFS[quiz.diff].label + "のベストは " + quizBest[quiz.diff] + "問）";
    $("#quizNext").hidden = true;
    $("#quizRetry").hidden = false;
    $("#quizBackSetup").hidden = false;
    $("#quizPStat").textContent = "";
    quiz.running = false;
  }
}
function quizEndRun(msg){
  quiz.running = false; quiz.phase = "idle";
  quizShowSetup();
  refreshQuizSetup();
  $("#quizConn").textContent = msg + " 記録は " + quiz.streak + "問連続正解 でした。";
}
function quizGiveUp(){
  quizStopPlayback();
  const rec = quiz.streak;
  quiz.running = false; quiz.phase = "idle";
  quizShowSetup();
  refreshQuizSetup();
  if(rec > 0) $("#quizConn").textContent = "おつかれさま！記録は " + rec + "問連続正解 でした。";
}

/* ----- quiz wiring ----- */
$("#pQuiz").addEventListener("click", openQuiz);
document.querySelectorAll("[data-close-quiz]").forEach(el=>el.addEventListener("click", closeQuiz));
document.querySelectorAll("#quizDiff [data-diff]").forEach(b=>b.addEventListener("click", ()=>{
  quiz.diff = b.getAttribute("data-diff");
  document.querySelectorAll("#quizDiff [data-diff]").forEach(x=>x.setAttribute("aria-pressed", x === b ? "true" : "false"));
}));
$("#quizLogin").addEventListener("click", ()=>{ spLogin().catch(()=>quizShowError("ログイン画面を開けませんでした。通信環境を確認してください。")); });
$("#quizLogout").addEventListener("click", ()=>{
  spSaveTokens(null);
  if(spPlayer){ try{ spPlayer.disconnect(); }catch(e){} spPlayer = null; spDeviceId = null; spReadyPromise = null; spInitPromise = null; }
  quizShowError("");
  refreshQuizSetup();
  $("#quizConn").textContent = "接続を解除しました。";
});
$("#quizSaveClient").addEventListener("click", ()=>{
  const v = $("#quizClientId").value.trim();
  spSaveClientId(v);
  quizShowError("");
  refreshQuizSetup();
  if(v) $("#quizConn").textContent = "Client IDを保存しました。Spotifyでログインしてください。";
});
/* Tapping the Redirect URI field selects it all, ready to copy
   into the Spotify app settings. */
$("#quizRedirectUri").addEventListener("click", ()=>{ const inp = $("#quizRedirectUri"); try{ inp.select(); }catch(e){} });
$("#quizStart").addEventListener("click", quizStartRun);
$("#quizReplay").addEventListener("click", ()=>{ if(quiz.current && (quiz.phase === "answering" || quiz.phase === "error")) quizPlayCurrentIntro(); });
document.addEventListener("visibilitychange", ()=>{
  /* Returning from the Spotify app: retry automatically so the user does
     not also have to tap もう一度聞く after switching back. */
  if(!document.hidden && spIsMobile && quiz.phase === "error" && quiz.current && !$("#quizModal").hidden) quizPlayCurrentIntro();
});
$("#quizNext").addEventListener("click", ()=>{ quizNextQuestion(); });
$("#quizRetry").addEventListener("click", quizStartRun);
$("#quizBackSetup").addEventListener("click", ()=>{ quiz.running = false; quiz.phase = "idle"; quizShowSetup(); refreshQuizSetup(); });
$("#quizGiveUp").addEventListener("click", quizGiveUp);
const quizInputEl = $("#quizInput");
quizInputEl.addEventListener("compositionstart", ()=>{ quizComposing = true; });
quizInputEl.addEventListener("compositionend", ()=>{ quizComposing = false; });
quizInputEl.addEventListener("keydown", e=>{ if(e.key === "Enter" && (e.isComposing || quizComposing)) e.preventDefault(); });
$("#quizForm").addEventListener("submit", e=>{ e.preventDefault(); if(quizComposing) return; quizSubmitAnswer(); });
refreshQuizBestUI();

/* Returning from Spotify: pick up ?code / ?error, verify state,
   exchange the code, clean the URL, and reopen the quiz so the
   user lands exactly where they left. */
(function(){
  let code = null, err = null, st = null;
  try{
    const u = new URL(location.href);
    code = u.searchParams.get("code");
    err = u.searchParams.get("error");
    st = u.searchParams.get("state");
    if(code || err){
      u.searchParams.delete("code"); u.searchParams.delete("error");
      u.searchParams.delete("state"); u.searchParams.delete("error_description");
      history.replaceState(null, "", u.pathname + u.search + u.hash);
    }
  }catch(e){}
  if(!code && !err) return;
  if(err){
    spAuthNotice = err === "access_denied"
      ? "Spotifyのログインがキャンセルされました。"
      : "Spotifyログインでエラーが発生しました（" + err + "）。Redirect URIがアプリに登録されているか確認してください。";
    openQuiz();
    return;
  }
  let savedState = null;
  const p = storage.session.getJSON(LS_SP_PKCE, null); if(p) savedState = p.s;
  if(savedState && st && savedState !== st){
    storage.session.remove(LS_SP_PKCE);
    spAuthNotice = "ログインの検証に失敗しました（state不一致）。もう一度ログインしてください。";
    openQuiz();
    return;
  }
  spExchangeCode(code).then(()=>{
    spAuthNotice = "Spotifyにログインしました。";
    openQuiz();
  }).catch(()=>{
    spAuthNotice = "ログインのトークン取得に失敗しました。Client IDとRedirect URIの設定を確認して、もう一度お試しください。";
    openQuiz();
  });
})();

