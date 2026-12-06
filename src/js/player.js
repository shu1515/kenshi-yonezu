/* ---------- player (single unified playback path for every control) ---------- */
function currentSong(){ return SONGS.find(s=>s.t===state.selected) || null; }

/* ---------- theme colour linkage (テーマカラー連動) ---------- */
/* Every selection change re-dyes the page: the song's jacket colour
   (s.c, the same value used for the disc tint) is adjusted into a
   readable range and published as --theme (the ambient background
   wash and stage tint) and --theme-accent (buttons, outlines, the
   progress bar, accent text). Both are registered <color>
   properties, so the change cross-fades over .8s instead of
   snapping. Dark mode lifts the accent instead of darkening it, so
   it stays legible on the dark background; if the OS scheme flips
   while the page is open, the current song's theme is recomputed. */
const themeMq = window.matchMedia("(prefers-color-scheme: dark)");
function hexToHsl(hex){
  const n = parseInt(String(hex).replace("#",""), 16);
  if(isNaN(n)) return [8, .68, .44];
  const r = (n>>16 & 255)/255, g = (n>>8 & 255)/255, b = (n & 255)/255;
  const mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2;
  if(mx === mn) return [220, .15, l];
  const d = mx-mn, s = l > .5 ? d/(2-mx-mn) : d/(mx+mn);
  let h = 0;
  if(mx === r) h = (g-b)/d + (g < b ? 6 : 0);
  else if(mx === g) h = (b-r)/d + 2;
  else h = (r-g)/d + 4;
  return [h*60, s, l];
}
function clampNum(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }
function applyTheme(s){
  if(!s) return;
  const hsl = hexToHsl(s.c || "#bc3524");
  const h = Math.round(hsl[0]), sat = hsl[1], lig = hsl[2];
  const dark = themeMq.matches;
  const accSat = clampNum(sat, .38, .78);
  const accLig = dark ? clampNum(lig, .52, .60) : clampNum(lig, .29, .37);
  const washSat = clampNum(sat, .30, .70);
  const washLig = dark ? clampNum(lig, .36, .48) : clampNum(lig, .34, .46);
  const root = document.documentElement;
  root.style.setProperty("--theme-accent", "hsl(" + h + " " + Math.round(accSat*100) + "% " + Math.round(accLig*100) + "%)");
  root.style.setProperty("--theme", "hsl(" + h + " " + Math.round(washSat*100) + "% " + Math.round(washLig*100) + "%)");
  root.setAttribute("data-theme-on", "");
}
if(themeMq.addEventListener) themeMq.addEventListener("change", ()=>{ applyTheme(currentSong()); });

/* ---------- Apple Music embed (full playback for subscribers) ---------- */
function embedUrl(s){ return s.apple.replace("https://music.apple.com","https://embed.music.apple.com").replace(/&uo=4/,""); }
let fullOpen = false;
function toggleFullPanel(){
  fullOpen = !fullOpen;
  const panel = $("#fullPanel"), frame = $("#fullFrame");
  panel.hidden = !fullOpen;
  if(fullOpen){
    const s = currentSong();
    if(s) frame.src = embedUrl(s);
    if(djOn){ djPause(); } else if(!audio.paused){ audio.pause(); }
  } else {
    frame.removeAttribute("src");
  }
  const ff = $("#frontFull");
  if(ff) ff.setAttribute("aria-expanded", fullOpen ? "true" : "false");
}

/* ---------- lyrics panel (links out to official sources; no lyrics text on this page) ---------- */
function openLyrics(s){
  if(!s) s = currentSong();
  if(!s) return;
  $("#lyricTitle").textContent = s.t;
  $("#lyricApple").href = s.apple;
  $("#lyricSearch").href = "https://www.google.com/search?q=" + encodeURIComponent("米津玄師 " + s.t + " 歌詞");
  $("#lyricModal").hidden = false;
}
function closeLyrics(){ $("#lyricModal").hidden = true; }
document.querySelectorAll("[data-close-lyric]").forEach(el=>el.addEventListener("click", closeLyrics));

/* ---------- song detail panel ---------- */
let detailTitle = null;
function openDetail(s){
  if(!s) s = currentSong();
  if(!s) return;
  detailTitle = s.t;
  const d = DETAILS[s.t] || {};
  $("#dTitle").textContent = s.t;
  /* Held rarity, same badge as the cards: shown only when owned. */
  const dRank = heldRank(s.t);
  const dRar = $("#dRarity");
  if(dRar){ dRar.innerHTML = rarBadgeHtml(dRank); dRar.hidden = !dRank; }
  $("#dDate").textContent = RELEASE_DATE[s.r] || (s.y + "年");
  $("#dRelease").textContent = s.r + "（" + (s.rt==="album" ? "アルバム" : "シングル") + "）";
  $("#dTieRow").style.display = d.tie ? "" : "none";
  if(d.tie) $("#dTie").textContent = d.tie;
  $("#dText").textContent = detailText(s);
  const src = $("#dSrc");
  src.href = d.src || WIKI_WORKS;
  src.textContent = d.srcLabel || "Wikipedia「米津玄師の作品」";
  $("#dApple").href = s.apple;
  $("#detailModal").hidden = false;
}
function closeDetail(){ $("#detailModal").hidden = true; }
document.querySelectorAll("[data-close-detail]").forEach(el=>el.addEventListener("click", closeDetail));
$("#dPlay").addEventListener("click", ()=>{
  const t = detailTitle;
  closeDetail();
  if(t) togglePlay(t);
});
$("#dCard").addEventListener("click", ()=>{
  const s = SONGS.find(x=>x.t===detailTitle);
  closeDetail();
  if(s) openShareCard(s);
});
document.addEventListener("keydown", e=>{ if(e.key==="Escape"){ closeLyrics(); closeDetail(); closeShareCard(); closeGacha(); closeImmersive(); closeQuiz(); } });

/* ---------- share card (シェアカード生成) ---------- */
/* A poster-style card (1080x1350) drawn on a canvas entirely on the
   device: jacket, title, artist, release date and release name over
   the song's own jacket colour, in the site's DotGothic16 dot style.
   The jacket is loaded from the same Apple CDN URL the page already
   displays, with crossOrigin="anonymous"; if it cannot be drawn
   (load error, or a tainted canvas that refuses export), the card
   falls back to a colour + vinyl + text version. Nothing is sent
   anywhere: the PNG is offered as a local download. */
function cardRgb(hex){
  const n = parseInt(String(hex || "#bc3524").replace("#",""), 16);
  if(isNaN(n)) return [188,53,36];
  return [n>>16 & 255, n>>8 & 255, n & 255];
}
function mixRgb(a, b, f){ return [Math.round(a[0]+(b[0]-a[0])*f), Math.round(a[1]+(b[1]-a[1])*f), Math.round(a[2]+(b[2]-a[2])*f)]; }
function rgbCss(c, a){ return a == null ? "rgb("+c[0]+","+c[1]+","+c[2]+")" : "rgba("+c[0]+","+c[1]+","+c[2]+","+a+")"; }
const CARD_CREAM = [246,239,221];
function cardTitleLines(ctx, text, maxW){
  let size = 92;
  const setF = ()=>{ ctx.font = size + "px 'DotGothic16', sans-serif"; };
  setF();
  while(size > 46 && ctx.measureText(text).width > maxW){ size -= 4; setF(); }
  if(ctx.measureText(text).width <= maxW) return { lines:[text], size:size };
  const chars = Array.from(text);
  let best = null;
  for(let i = 1; i < chars.length; i++){
    const a = chars.slice(0, i).join(""), b = chars.slice(i).join("");
    const w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
    if(!best || w < best.w) best = { a:a, b:b, w:w };
  }
  while(size > 34 && best && best.w > maxW){
    size -= 4; setF();
    best.w = Math.max(ctx.measureText(best.a).width, ctx.measureText(best.b).width);
  }
  return { lines: best ? [best.a, best.b] : [text], size:size };
}
function drawShareCard(ctx, s, img){
  const W = 1080, H = 1350;
  const base = cardRgb(s.c);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, rgbCss(mixRgb(base, [10,8,6], .58)));
  g.addColorStop(1, rgbCss(mixRgb(base, [6,5,4], .8)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  /* pixel dot texture */
  ctx.fillStyle = rgbCss(mixRgb(base, CARD_CREAM, .25), .15);
  for(let y = 40; y < H - 20; y += 54) for(let x = 40; x < W - 20; x += 54) ctx.fillRect(x, y, 7, 7);
  /* frame + corner squares, echoing the site's stepped pixel chrome */
  ctx.strokeStyle = rgbCss(CARD_CREAM); ctx.lineWidth = 6;
  ctx.strokeRect(34, 34, W - 68, H - 68);
  ctx.fillStyle = rgbCss(mixRgb(base, CARD_CREAM, .2));
  [[34,34],[W-34,34],[34,H-34],[W-34,H-34]].forEach(p=>{ ctx.fillRect(p[0]-13, p[1]-13, 26, 26); });
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = rgbCss(mixRgb(base, CARD_CREAM, .55));
  ctx.font = "700 34px 'DotGothic16', sans-serif";
  ctx.fillText("K E N S H I   Y O N E Z U", W/2, 116);
  /* jacket (or the colour + vinyl fallback) */
  const jx = 220, jy = 158, js = 640;
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(jx + 16, jy + 16, js, js);
  if(img){
    ctx.drawImage(img, jx, jy, js, js);
  } else {
    ctx.fillStyle = rgbCss(mixRgb(base, [0,0,0], .18)); ctx.fillRect(jx, jy, js, js);
    const cx = jx + js/2, cy = jy + js/2;
    ctx.beginPath(); ctx.arc(cx, cy, 252, 0, 6.284); ctx.fillStyle = "#0b0b0d"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(246,239,221,.16)";
    [208, 168, 128].forEach(r=>{ ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.284); ctx.stroke(); });
    ctx.beginPath(); ctx.arc(cx, cy, 92, 0, 6.284); ctx.fillStyle = rgbCss(base); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 6.284); ctx.fillStyle = rgbCss(CARD_CREAM); ctx.fill();
  }
  ctx.lineWidth = 6; ctx.strokeStyle = rgbCss(CARD_CREAM); ctx.strokeRect(jx, jy, js, js);
  /* title, fitted or wrapped to two lines */
  const tl = cardTitleLines(ctx, s.t, 880);
  ctx.fillStyle = rgbCss(CARD_CREAM);
  let ty = 892;
  tl.lines.forEach((ln, i)=>{ ctx.fillText(ln, W/2, ty + i * tl.size * 1.28); });
  ty += (tl.lines.length - 1) * tl.size * 1.28 + 80;
  ctx.font = "46px 'DotGothic16', sans-serif";
  ctx.fillStyle = rgbCss(mixRgb(base, CARD_CREAM, .68));
  ctx.fillText("米津玄師", W/2, ty);
  ty += 56;
  ctx.fillStyle = rgbCss(mixRgb(base, CARD_CREAM, .3));
  for(let i = -2; i <= 2; i++) ctx.fillRect(W/2 + i * 38 - 6, ty - 12, 12, 12);
  ty += 50;
  ctx.font = "38px 'DotGothic16', sans-serif";
  ctx.fillStyle = rgbCss(CARD_CREAM, .92);
  ctx.fillText((RELEASE_DATE[s.r] || (s.y + "年")) + " リリース", W/2, ty);
  ty += 54;
  ctx.fillText("収録： " + s.r + "（" + (s.rt === "album" ? "アルバム" : "シングル") + "）", W/2, ty);
  ctx.font = "30px 'DotGothic16', sans-serif";
  ctx.fillStyle = rgbCss(CARD_CREAM, .55);
  ctx.fillText("米津玄師 全曲サイト", W/2, H - 64);
}
function loadCardImage(s){
  return new Promise(res=>{
    const im = new Image();
    im.crossOrigin = "anonymous";
    const to = setTimeout(()=>res(null), 8000);
    im.onload = ()=>{ clearTimeout(to); res(im); };
    im.onerror = ()=>{ clearTimeout(to); res(null); };
    im.src = artUrl(s, 600);
  });
}
function canvasBlob(cv){
  return new Promise(res=>{ try { cv.toBlob(b=>res(b), "image/png"); } catch(e){ res(null); } });
}
let cardUrl = null;
async function buildShareCard(s){
  const status = $("#cardStatus"), dl = $("#cardDownload"), cv = $("#cardCanvas");
  status.hidden = false;
  status.textContent = "カードを作成しています…";
  dl.removeAttribute("href"); dl.classList.add("is-disabled");
  if(cardUrl){ URL.revokeObjectURL(cardUrl); cardUrl = null; }
  try { await document.fonts.load("92px 'DotGothic16'"); await document.fonts.load("46px 'DotGothic16'"); await document.fonts.load("38px 'DotGothic16'"); } catch(e){}
  const img = await loadCardImage(s);
  const ctx = cv.getContext("2d");
  drawShareCard(ctx, s, img);
  let blob = await canvasBlob(cv);
  if(!blob && img){
    /* the jacket tainted the canvas: redraw without it and export again */
    drawShareCard(ctx, s, null);
    blob = await canvasBlob(cv);
  }
  if(!blob){ status.textContent = "カードを作成できませんでした。もう一度お試しください。"; return; }
  cardUrl = URL.createObjectURL(blob);
  dl.href = cardUrl;
  dl.setAttribute("download", "米津玄師_" + String(s.t).replace(/[\\/:*?"<>|]/g, "_") + "_シェアカード.png");
  dl.classList.remove("is-disabled");
  if(img) status.hidden = true;
  else status.textContent = "ジャケット画像を読み込めなかったため、色と文字だけのカードを作成しました。";
}
function openShareCard(s){
  if(!s) s = currentSong();
  if(!s) return;
  $("#cardTitle").textContent = s.t;
  $("#cardModal").hidden = false;
  buildShareCard(s);
}
function closeShareCard(){ const m = $("#cardModal"); if(m) m.hidden = true; }
document.querySelectorAll("[data-close-card]").forEach(el=>el.addEventListener("click", closeShareCard));

let loadedTitle = null;
let playAttempted = false;
function showPlayError(msg){
  const el = $("#pError");
  el.textContent = msg;
  el.hidden = false;
}
function hidePlayError(){
  const el = $("#pError");
  el.hidden = true;
  el.textContent = "";
}
function setSource(s){
  if(djOn){ djLoadIntoPrimary(s); return; }
  audio.pause();
  audio.src = s.prev;
  audio.load();
  audio._t = s.t;
  loadedTitle = s.t;
}
function ensureSource(s){
  if(loadedTitle !== s.t || !audio.currentSrc || audio.error){ setSource(s); }
}
/* The one and only play() call site. Always invoked synchronously from a click handler. */
function playPreview(){
  if(djOn){ djPlayCurrent(); return; }
  const s = currentSong(); if(!s) return;
  bringSelectedToFront();
  hidePlayError();
  playAttempted = true;
  ensureSource(s);
  let p;
  try { p = audio.play(); }
  catch(e){ showPlayError("試聴を再生できませんでした。もう一度タップしてみてください。"); return; }
  if(p && typeof p.catch === "function"){
    p.catch(()=>{
      showPlayError("試聴を再生できませんでした。通信環境を確認して、もう一度タップしてみてください。");
    });
  }
}
function selectSong(title, autoplay){
  const s = SONGS.find(x=>x.t===title); if(!s) return;
  /* Channel-change zap when the selection actually moves to another
     song (not on the initial load selection, not on re-taps). */
  if(state.selected && state.selected !== title) zap();
  state.selected = title;
  hidePlayError();
  playAttempted = false;
  ensureSource(s);
  const pa = $("#pArt");
  pa.dataset.hi = "1"; delete pa.dataset.fb;
  pa.src = artUrl(s, 3000); pa.alt = s.r+" のジャケット";
  $("#pTitle").textContent = s.t;
  $("#pSub").textContent = s.r + " ・ " + s.y + "年" + (fmtDur(s.ms)?" ・ "+fmtDur(s.ms):"") + " ・ 30秒プレビュー";
  const yt = ytUrl(s);
  $("#pLinks").innerHTML =
    (yt ? '<a class="yt" href="'+yt+'" target="_blank" rel="noopener">'+ICON_MV+'<span>MV</span></a>' : '') +
    '<a class="am" href="'+s.apple+'" target="_blank" rel="noopener">'+ICON_NOTE+'<span>Apple Music</span></a>' +
    '<button type="button" id="pLyric" aria-label="歌詞を見る">'+ICON_LYRIC+'<span>歌詞</span></button>' +
    '<button type="button" id="pDetail" aria-label="曲の詳細を見る">'+ICON_INFO+'<span>詳細</span></button>' +
    '<button type="button" id="pCard" aria-label="シェアカードを作る">'+ICON_CARD+'<span>カード</span></button>';
  const plb = $("#pLyric");
  if(plb) plb.addEventListener("click", ()=>openLyrics(s));
  const pdb = $("#pDetail");
  if(pdb) pdb.addEventListener("click", ()=>openDetail(s));
  const pcb = $("#pCard");
  if(pcb) pcb.addEventListener("click", ()=>openShareCard(s));
  $("#player").style.setProperty("--tint", s.c || "#3a3a40");
  applyTheme(s);
  renderWaves(s);
  if(fullOpen){ $("#fullFrame").src = embedUrl(s); }
  if(autoplay){ playPreview(); }
  renderList(filtered());
  bringSelectedToFront();
  syncImmersive();
  syncPlayUI();
}
function togglePlay(title){
  if(state.selected !== title){ selectSong(title, true); return; }
  if(djOn){ if(djAnyPlaying()){ djPause(); } else { playPreview(); } return; }
  if(audio.paused){ playPreview(); } else { audio.pause(); }
}
/* Lightweight in-place UI sync on play/pause: no grid/ring re-render, so a
   re-render can never interrupt or restart an in-flight play() request. */
function syncPlayUI(){
  const playing = state.playing;
  const pp = $("#pPlay");
  pp.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  pp.classList.toggle("is-playing", playing);
  pp.setAttribute("aria-label", playing ? "一時停止" : "再生");
  /* Phosphor glow around the player title/artwork while playing. */
  $("#player").classList.toggle("is-playing", playing);
  $("#pArt").classList.toggle("spin", playing);
  document.querySelectorAll("[data-play]").forEach(b=>{
    const on = playing && b.dataset.play === state.selected;
    b.classList.toggle("on", on);
    b.innerHTML = on ? ICON_PAUSE + "<span>停止</span>" : ICON_PLAY + "<span>試聴</span>";
  });
  const fp = $("#frontPlay");
  if(fp){
    const on = playing && fp.dataset.ftitle === state.selected;
    fp.innerHTML = on ? ICON_PAUSE + "<span>試聴を止める</span>" : ICON_PLAY + "<span>試聴する</span>";
  }
  document.querySelectorAll(".card, .tl-row, .shelf-item").forEach(c=>{
    const v = c.querySelector(".vinyl");
    if(v){ v.classList.toggle("playing", playing && v.dataset.select === state.selected); }
  });
  document.querySelectorAll(".disc").forEach(d=>{
    d.classList.toggle("playing", playing && d.dataset.title === state.selected);
  });
  /* Immersive view follows the same play state. */
  const ip = $("#immPlay");
  if(ip){
    ip.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    ip.setAttribute("aria-label", playing ? "一時停止" : "再生");
  }
  const idisc = $("#immDisc");
  if(idisc) idisc.classList.toggle("playing", playing);
  const imm = $("#immersive");
  if(imm) imm.classList.toggle("is-playing", playing);
  /* Waveform flow animation runs only while playing. */
  const pw = $("#pWave"); if(pw) pw.classList.toggle("is-playing", playing);
  const iw = $("#immWave"); if(iw) iw.classList.toggle("is-playing", playing);
  /* Floating title letters run only while playing: pausing stops new
     characters (ones already afloat fade out on their own), and a song
     change restarts from the new title's first character. */
  if(playing) startFloat(); else stopFloat();
}

/* ---------- floating title letters (曲名の文字が浮かぶ演出) ---------- */
/* While a preview plays, the current song's title — characters of the
   song name only, never lyric text — floats up out of the playing
   record: one character every 420ms from the top of the disc, rising
   with a slight sway all the way up the screen until it passes the
   top edge of the viewport and is removed, then the title loops
   after a short pause. The layers are fixed to the viewport, so
   spawn positions are plain viewport coordinates taken live from
   each anchor's getBoundingClientRect: the letters escape the ring
   frame and cross whatever sits above the disc. Three anchors are
   fed each tick: the playing ring disc (found live, so the letters
   follow it even mid-drag), the playing song's own record in the
   song list (a grid card's vinyl, or the shelf disc while it is
   slid out of its sleeve — only the one playing song, never every
   card), and, while 鑑賞モード is open, the big immersive disc.
   Each character's rise distance and duration are set from its
   spawn height, so it reaches just past the top of the screen at a
   steady pace instead of fading out mid-screen. Anchors scrolled
   out of the viewport are skipped. Disabled entirely under
   prefers-reduced-motion. */
const floatMq = window.matchMedia("(prefers-reduced-motion: reduce)");
let floatTimer = null, floatTitle = null, floatChars = [], floatIdx = 0, floatWait = 0;
function spawnFloatChar(layer, anchor, ch, small){
  if(!layer || !anchor) return;
  const ar = anchor.getBoundingClientRect();
  if(!ar.width) return;
  /* Only discs actually on screen shed letters. */
  if(ar.bottom < 8 || ar.top > window.innerHeight - 8) return;
  const el = document.createElement("span");
  el.className = "float-char" + (small ? " fc-list" : "");
  el.textContent = ch;
  layer.appendChild(el);
  const fs = parseFloat(window.getComputedStyle(el).fontSize) || 24;
  const spawnY = ar.top + ar.height * .16;
  const jx = (Math.random()*2 - 1) * ar.width * .22;
  el.style.left = (ar.left + ar.width/2 + jx) + "px";
  el.style.top = spawnY + "px";
  /* Rise far enough that the character fully clears the top edge of
     the screen, at roughly 105px/s (capped), so a disc low on the
     page sends its letters on a long climb instead of a quick fade. */
  const rise = Math.max(60, Math.round(spawnY + fs + 14));
  const dur = Math.round(Math.min(7000, Math.max(1100, rise / 0.105)));
  el.style.setProperty("--rise", rise + "px");
  el.style.animationDuration = dur + "ms";
  el.style.setProperty("--sw", (6 + Math.random()*9).toFixed(1) + "px");
  el.style.setProperty("--sw2", (Math.random()*10 - 5).toFixed(1) + "px");
  setTimeout(()=>{ el.remove(); }, dur + 80);
}
function floatTick(){
  if(!state.playing){ stopFloat(); return; }
  if(floatIdx >= floatChars.length){
    /* Title finished: hold a short pause, then loop from the top. */
    floatWait++;
    if(floatWait >= 3){ floatIdx = 0; floatWait = 0; }
    return;
  }
  const ch = floatChars[floatIdx];
  floatIdx++;
  if(ch === " " || ch === "　") return;
  const s = currentSong();
  const tint = (s && s.c) || "#e4573d";
  const rl = $("#ringFloat");
  if(rl){
    rl.style.setProperty("--tint", tint);
    spawnFloatChar(rl, ring.querySelector(".disc.playing"), ch, false);
    /* The song list joins in: the playing song's own record — a grid
       card's vinyl, or the shelf disc while it is slid out of its
       sleeve — sheds the same character on the same beat. */
    let listAnchor = null;
    if(state.view === "grid"){
      listAnchor = document.querySelector("#grid .card .vinyl.playing");
    } else if(state.view === "shelf"){
      const d = document.querySelector("#shelf .shelf-disc.playing");
      if(d){
        const item = d.closest(".shelf-item");
        if(item && (item.classList.contains("selected") || item.matches(":hover") || item.matches(":focus-within"))) listAnchor = d;
      }
    }
    if(listAnchor) spawnFloatChar(rl, listAnchor, ch, true);
  }
  if(immOpen){
    const il = $("#immFloat");
    if(il){ il.style.setProperty("--tint", tint); spawnFloatChar(il, $("#immDisc"), ch, false); }
  }
}
function startFloat(){
  if(floatMq.matches) return;
  const s = currentSong(); if(!s) return;
  if(floatTimer && floatTitle === s.t) return;
  stopFloat();
  document.querySelectorAll(".float-char").forEach(el=>el.remove());
  floatTitle = s.t;
  floatChars = Array.from(s.t);
  floatIdx = 0; floatWait = 0;
  floatTick();
  floatTimer = setInterval(floatTick, 420);
}
function stopFloat(){
  if(floatTimer){ clearInterval(floatTimer); floatTimer = null; }
}
audio.addEventListener("play", ()=>{ state.playing=true; syncPlayUI(); });
audio.addEventListener("playing", ()=>{ state.playing=true; hidePlayError(); syncPlayUI(); });
audio.addEventListener("pause", ()=>{ if(djOn && !audioB.paused) return; state.playing=false; syncPlayUI(); });
/* Continuous playback: only a natural 'ended' advances to the next song in
   the currently displayed (filtered/sorted) list, looping back to the top.
   A user pause never advances. */
function playNextInList(){
  const list = filtered();
  if(!list.length){ state.playing=false; syncPlayUI(); return; }
  const i = list.findIndex(s=>s.t===state.selected);
  const next = list[(i+1)%list.length];
  selectSong(next.t, true);
  const ri = ringSongs.findIndex(s=>s.t===next.t);
  if(ri>=0 && stepAngle){ rotation = -ri*stepAngle; applyRotation(false); syncPlayUI(); }
}
audio.addEventListener("ended", ()=>onDeckEnded(audio));
audio.addEventListener("error", ()=>{
  if(!playAttempted) return;
  if(!state.selected || loadedTitle !== state.selected) return;
  showPlayError("試聴データの読み込みに失敗しました。通信環境を確認して、もう一度タップしてみてください。");
});
function updateProgress(deck){
  if(deck.duration){
    const pct = (deck.currentTime/deck.duration*100)+"%";
    $("#pBarFill").style.width = pct;
    const ib = $("#immBarFill"); if(ib) ib.style.width = pct;
    setWaveProgress(deck.currentTime/deck.duration);
  }
}
audio.addEventListener("timeupdate", ()=>{
  if(djOn && djCurDeck() !== audio) return;
  updateProgress(audio);
  if(djOn) djMaybeFade(audio);
});
