/* ---------- gacha (推し曲ガチャ) ---------- */
/* Draws one song at random from the currently displayed
   (filtered/sorted) list. The modal's disc swaps jackets on a
   slowing timer — fast slot-machine flicker easing out to a stop —
   with a light CRT zap at the start and at the landing; the disc's
   own rotation slows with the same curve. The winning song becomes
   the selection via selectSong (no autoplay: browser rules aside,
   the result panel's 再生する button is the play path, one tap from
   the result). もう一度 re-rolls from the same snapshot rules.
   Under prefers-reduced-motion there is no flicker at all: the
   result appears immediately. An empty filtered list cannot spin
   and says so in the panel instead. */
/* ---------- rarity, collection & dup points ---------- */
/* Every draw also rolls a rarity, in order: エピック 1/100 first,
   then レア 1/50 if that missed, otherwise ノーマル. The winning
   song is saved into the collection as its best-held rank
   (1 ノーマル / 2 レア / 3 エピック); a draw at or below the rank
   already held is a duplicate and pays dup points instead
   (ノーマル 1pt / レア 50pt / エピック 200pt). Points are spent
   on the multi gacha below (10連 = 10pt / 100連 = 100pt). Both the
   collection and the point balance persist in this browser's
   localStorage only. */
const RARITY_RANK = { normal:1, rare:2, epic:3 };
const RARITY_LABEL = { normal:"ノーマル", rare:"レア", epic:"エピック" };
const DUP_PT = { normal:1, rare:50, epic:200 };
let collection = {}, dupPoints = 0;
try{
  const rawC = storage.get(LS_COL_KEY);
  if(rawC){ const o = JSON.parse(rawC); if(o && typeof o==="object" && !Array.isArray(o)) collection = o; }
  const rawP = parseInt(storage.get(LS_PT_KEY), 10);
  if(!isNaN(rawP) && rawP >= 0) dupPoints = rawP;
}catch(e){ /* storage blocked (private mode etc.): play on in-memory */ }
function saveCollection(){ storage.setJSON(LS_COL_KEY, collection); }
function savePoints(){ storage.set(LS_PT_KEY, String(dupPoints)); }
function rollRarity(){
  if(Math.random() < 1/100) return "epic";
  if(Math.random() < 1/50) return "rare";
  return "normal";
}
let gachaMultiCount = 0, gachaMultiSpinning = false, gachaBusy = false;
function updateGachaPoints(){
  const el = $("#gachaPoints");
  if(el) el.innerHTML = "ダブりポイント： <b>" + dupPoints + "</b> pt";
  updateMultiButtons();
}
/* The draw buttons share one state, with one exception: while a
   spin is running, シングル stays enabled and doubles as the
   skip trigger (its click handler routes to gachaSkip), so the
   same spot can be tapped straight through menu → spin → result
   → next draw without the finger ever moving. The multi draws
   lock during a spin and additionally need their point cost in
   the balance. The empty case is announced by #gachaNote, so
   the shortage line only speaks about points. */
function updateMultiButtons(){
  const b1 = $("#gachaSingle"), b10 = $("#gacha10"), b100 = $("#gacha100"), sh = $("#gachaShortage");
  if(!b10 || !b100) return;
  const empty = !filtered().length;
  const busy = gachaBusy || gachaMultiSpinning;
  if(b1) b1.disabled = empty;
  b10.disabled = busy || empty || dupPoints < 10;
  b100.disabled = busy || empty || dupPoints < 100;
  if(!sh) return;
  if(empty){
    sh.hidden = true;
    sh.textContent = "";
  } else if(dupPoints < 10){
    sh.hidden = false;
    sh.textContent = "ポイントが不足しています（10連まであと " + (10 - dupPoints) + "pt）";
  } else if(dupPoints < 100){
    sh.hidden = false;
    sh.textContent = "100連にはあと " + (100 - dupPoints) + "pt 必要です";
  } else {
    sh.hidden = true;
    sh.textContent = "";
  }
}
let flashTimer = 0;
function flashScreen(){
  if(reduceMotionMq.matches) return;
  const el = $("#fxFlash"); if(!el) return;
  el.classList.remove("on");
  void el.offsetWidth; /* restart the flash animation */
  el.classList.add("on");
  clearTimeout(flashTimer);
  flashTimer = setTimeout(()=>el.classList.remove("on"), 950);
}

let gachaTimer = null, gachaResult = null, gachaRarity = "normal";
/* Skip support: the outcome of a spin is fixed before its animation
   starts (single: gachaPendingTarget + gachaRarity; multi: the fully
   settled gachaMultiPending). A click / tap / Enter / Space during
   the spin jumps INSTANTLY to that final state — no fast-forward.
   The pending slot is cleared before the finish runs, so the timer
   and a skip can never both settle the same draw twice. */
let gachaPendingTarget = null, gachaMultiPending = null;
function gachaSetSpinningUI(on){
  const hint = $("#gachaSkipHint");
  if(hint) hint.hidden = !on;
  const card = document.querySelector(".gacha-card");
  if(card) card.classList.toggle("is-spinning", !!on);
}
function gachaSkip(){
  if(gachaMultiSpinning && gachaMultiPending){
    const p = gachaMultiPending;
    gachaMultiPending = null;
    gachaPendingTarget = null;
    gachaSetSpinningUI(false);
    gachaStopSpin();
    showMultiResults(p.count, p.cost, p.results, p.totalGain, p.newCounts);
    return true;
  }
  if(gachaBusy && !gachaMultiSpinning && gachaPendingTarget){
    const t = gachaPendingTarget;
    gachaPendingTarget = null;
    gachaSetSpinningUI(false);
    gachaFinish(t);
    return true;
  }
  return false;
}
function gachaShowSong(s){
  const disc = $("#gachaDisc"), art = $("#gachaArt");
  disc.style.setProperty("--tint", s.c || "#3a3a40");
  art.dataset.hi = "1"; delete art.dataset.fb;
  art.src = artUrl(s, 1200);
  art.alt = s.r + " のジャケット";
  $("#gachaSong").textContent = s.t;
  $("#gachaMeta").textContent = s.r + " ・ " + s.y + "年 ・ " + (s.rt==="album" ? "アルバム収録" : "シングル");
}
function gachaStopSpin(){
  if(gachaTimer){ clearTimeout(gachaTimer); gachaTimer = null; }
  const disc = $("#gachaDisc");
  if(disc) disc.classList.remove("spinning");
}
function gachaFinish(target){
  gachaPendingTarget = null;
  gachaSetSpinningUI(false);
  gachaStopSpin();
  gachaBusy = false;
  gachaResult = target;
  const rarity = gachaRarity || "normal";
  const rank = RARITY_RANK[rarity];
  gachaShowSong(target);
  selectSong(target.t, false);
  const disc = $("#gachaDisc");
  disc.classList.add("result", "rar-" + rarity);
  /* Collection / dup-point settlement: a draw above the rank
     already held upgrades the collection (no points); at or below
     it, the draw is a duplicate and pays points by its own rarity. */
  const prev = collection[target.t] || 0;
  const rb = $("#gachaRarityBadge");
  rb.textContent = RARITY_LABEL[rarity];
  rb.className = "rar-badge r-" + rarity;
  $("#gachaBadges").hidden = false;
  if(rank > prev){
    collection[target.t] = rank;
    saveCollection();
    $("#gachaNewBadge").hidden = false;
    $("#gachaDupBadge").hidden = true;
    $("#gachaStatus").textContent = prev ? "レアリティアップ！" : "この曲に決まり！";
  } else {
    const gain = DUP_PT[rarity];
    dupPoints += gain;
    savePoints();
    $("#gachaNewBadge").hidden = true;
    const db = $("#gachaDupBadge");
    db.textContent = "ダブり +" + gain + "pt";
    db.hidden = false;
    $("#gachaStatus").textContent = "ダブり！ +" + gain + "pt ゲット";
  }
  updateGachaPoints();
  /* selectSong above rendered the list BEFORE this draw settled,
     so render once more now that the held rarity is final. */
  if(state.view === "collection") renderCollection(); else renderList(filtered());
  refreshRingRarity();
  if(immOpen) syncImmersive();
  /* Landing effects: the usual channel zap for ノーマル / レア;
     エピック gets the zap plus a full-screen prism flash. */
  zap();
  if(rarity === "epic") flashScreen();
  $("#gachaPlay").hidden = false;
  $("#gachaCollection").disabled = false;
}
/* ---------- multi gacha (10連 / 100連) ---------- */
/* Same per-draw rules as the single gacha, applied one by one in
   order: pick from the currently filtered list, roll rarity
   (エピック 1/100 → レア 1/50 → ノーマル), settle collection /
   dup points immediately, so a song drawn twice inside one multi
   sees the rank the earlier draw just earned. The cost (10pt for
   10連, 100pt for 100連) is deducted from the dup-point balance
   up front; dup points earned inside the multi are added back as
   each draw settles. The spin is one short bulk flicker, then the
   full result grid — rare / epic framed, NEW vs dup tagged. */
/* The single view and the multi results are the stage's two
   panels; swapping them never changes the frame, because both
   fill the stage exactly (see .gacha-stage in the CSS). */
function setSingleGachaVisible(v){
  const sv = $("#gachaSingleView"); if(sv) sv.style.display = v ? "" : "none";
  const bd = $("#gachaBadges"); if(bd && !v) bd.hidden = true;
}
function hideMultiResults(){
  const w = $("#gachaMultiResults"); if(w) w.hidden = true;
  setSingleGachaVisible(true);
}
function applyOneDraw(target, rarity){
  const rank = RARITY_RANK[rarity];
  const prev = collection[target.t] || 0;
  if(rank > prev){
    collection[target.t] = rank;
    return { song:target, rarity:rarity, rank:rank, prev:prev, isNew:true, gain:0 };
  }
  const gain = DUP_PT[rarity];
  dupPoints += gain;
  return { song:target, rarity:rarity, rank:rank, prev:prev, isNew:false, gain:gain };
}
function showMultiResults(count, cost, results, totalGain, newCounts){
  gachaMultiPending = null;
  gachaPendingTarget = null;
  gachaSetSpinningUI(false);
  gachaMultiSpinning = false;
  gachaBusy = false;
  setSingleGachaVisible(false);
  $("#gachaPlay").hidden = true;
  $("#gachaCollection").disabled = false;
  const w = $("#gachaMultiResults");
  w.hidden = false;
  $("#gachaMultiSummary").innerHTML =
    count + "連ガチャ結果<br>" +
    "消費： <b>" + cost + "</b> pt　／　ダブりで獲得： <b>+" + totalGain + "</b> pt<br>" +
    "新規入手： ノーマル " + newCounts.normal + "曲 ・ レア " + newCounts.rare + "曲 ・ エピック " + newCounts.epic + "曲<br>" +
    "残高： <b>" + dupPoints + "</b> pt";
  $("#gachaMultiGrid").innerHTML = results.map(function(r){
    const s = r.song;
    const rarCls = r.rarity === "epic" ? " rar-epic" : r.rarity === "rare" ? " rar-rare" : "";
    const rarTag = '<span class="gm-tag r-' + r.rarity + '">' + RARITY_LABEL[r.rarity] + '</span>';
    const ndTag = r.isNew ? '<span class="gm-tag t-new">NEW!</span>' : '<span class="gm-tag t-dup">ダブり +' + r.gain + 'pt</span>';
    return '<button type="button" class="gm-item' + rarCls + '" data-multi-title="' + escapeHtml(s.t) + '" aria-label="' + escapeHtml(s.t) + ' を選択">' +
      '<span class="gm-art"><img loading="lazy" data-hi="1" src="' + artUrl(s, 600) + '" alt="" /></span>' +
      '<span class="gm-title">' + escapeHtml(s.t) + '</span>' +
      '<span class="gm-tags">' + rarTag + ndTag + '</span></button>';
  }).join("");
  const grid = $("#gachaMultiGrid");
  if(grid) grid.scrollTop = 0;
  updateGachaPoints();
  /* The draws above changed held rarities: refresh the list behind
     the modal (and the immersive view, if open) right away, not
     only when the collection view happens to be showing. */
  if(state.view === "collection") renderCollection(); else renderList(filtered());
  refreshRingRarity();
  if(immOpen) syncImmersive();
  zap();
  if(results.some(function(r){ return r.rarity === "epic"; })) flashScreen();
}
function startMultiGacha(count){
  const cost = count;
  const list = filtered();
  if(!list.length || dupPoints < cost || gachaBusy || gachaMultiSpinning) { updateMultiButtons(); return; }
  gachaStopSpin();
  gachaPendingTarget = null;
  gachaMultiPending = null;
  gachaSetSpinningUI(false);
  hideMultiResults();
  gachaResult = null;
  gachaMultiCount = count;
  /* Deduct up front, then settle each draw in order. */
  dupPoints -= cost;
  savePoints();
  const results = [];
  let totalGain = 0;
  const newCounts = { normal:0, rare:0, epic:0 };
  for(let i = 0; i < count; i++){
    const target = list[Math.floor(Math.random() * list.length)];
    const rarity = rollRarity();
    const settled = applyOneDraw(target, rarity);
    if(settled.isNew) newCounts[rarity]++;
    totalGain += settled.gain;
    results.push(settled);
  }
  saveCollection();
  savePoints();
  updateGachaPoints();
  if(state.view === "collection") renderCollection();
  if(reduceMotionMq.matches){ showMultiResults(count, cost, results, totalGain, newCounts); return; }
  /* Short bulk spin: one fast flicker of jackets on the disc,
     regardless of 10 or 100 draws. */
  gachaMultiPending = { count:count, cost:cost, results:results, totalGain:totalGain, newCounts:newCounts };
  gachaMultiSpinning = true;
  gachaBusy = true;
  gachaSetSpinningUI(true);
  updateMultiButtons();
  $("#gachaNote").hidden = true;
  $("#gachaBadges").hidden = true;
  $("#gachaPlay").hidden = true;
  $("#gachaCollection").disabled = true;
  const disc = $("#gachaDisc");
  disc.classList.remove("result", "rar-normal", "rar-rare", "rar-epic");
  disc.classList.add("spinning");
  const st = $("#gachaStatus"); if(st){ st.style.display = ""; st.textContent = count + "連ガチャ回転中…"; }
  zap();
  let step = 0;
  const totalSteps = 14;
  const recIn = disc.querySelector(".rec-in");
  const tick = function(){
    step++;
    gachaShowSong(list[Math.floor(Math.random() * list.length)]);
    if(recIn) recIn.style.animationDuration = "140ms";
    if(step >= totalSteps){
      gachaStopSpin();
      showMultiResults(count, cost, results, totalGain, newCounts);
      return;
    }
    gachaTimer = setTimeout(tick, 55);
  };
  tick();
}
function startGacha(){
  gachaStopSpin();
  gachaPendingTarget = null;
  gachaMultiPending = null;
  gachaSetSpinningUI(false);
  hideMultiResults();
  gachaBusy = true;
  gachaResult = null;
  gachaRarity = "normal";
  const disc = $("#gachaDisc");
  disc.classList.remove("result", "rar-normal", "rar-rare", "rar-epic");
  $("#gachaPlay").hidden = true;
  $("#gachaCollection").disabled = false;
  $("#gachaBadges").hidden = true;
  $("#gachaStatus").textContent = "";
  updateGachaPoints();
  const list = filtered();
  if(!list.length){
    gachaBusy = false;
    updateGachaPoints();
    $("#gachaNote").hidden = false;
    $("#gachaSong").textContent = "—";
    $("#gachaMeta").textContent = "";
    $("#gachaArt").removeAttribute("src");
    return;
  }
  $("#gachaNote").hidden = true;
  const target = list[Math.floor(Math.random()*list.length)];
  gachaRarity = rollRarity();
  if(reduceMotionMq.matches){ gachaFinish(target); return; }
  gachaPendingTarget = target;
  $("#gachaCollection").disabled = true;
  disc.classList.add("spinning");
  gachaSetSpinningUI(true);
  $("#gachaStatus").textContent = "ガチャ回転中…";
  zap();
  let step = 0;
  const totalSteps = 26 + Math.floor(Math.random()*8);
  const recIn = disc.querySelector(".rec-in");
  const tick = ()=>{
    step++;
    const f = step/totalSteps;
    gachaShowSong(step >= totalSteps ? target : list[Math.floor(Math.random()*list.length)]);
    /* The disc's spin period stretches with the swap interval, so
       the rotation eases out together with the flicker. */
    const delay = Math.round(45 + Math.pow(f, 2.2)*330);
    if(recIn) recIn.style.animationDuration = Math.max(140, delay*7) + "ms";
    if(step >= totalSteps){ gachaFinish(target); return; }
    gachaTimer = setTimeout(tick, delay);
  };
  tick();
}
/* Opening the gacha no longer draws anything: the modal first
   shows its menu state — a blank record, the points balance and
   the three draw choices (シングル（無料） / 10連 / 100連) — and
   only the button the user presses starts a draw. After a result
   the same three buttons stay on screen, so the next draw is
   chosen the same way; the single result keeps its 再生する
   button. With an empty filtered list all three stay disabled
   and #gachaNote says why. */
function gachaResetToMenu(){
  gachaStopSpin();
  gachaPendingTarget = null;
  gachaMultiPending = null;
  gachaSetSpinningUI(false);
  gachaBusy = false;
  gachaMultiSpinning = false;
  gachaResult = null;
  hideMultiResults();
  const disc = $("#gachaDisc");
  disc.classList.remove("result", "rar-normal", "rar-rare", "rar-epic");
  disc.style.setProperty("--tint", "#3a3a40");
  const art = $("#gachaArt");
  art.removeAttribute("src");
  delete art.dataset.fb;
  $("#gachaBadges").hidden = true;
  $("#gachaPlay").hidden = true;
  $("#gachaStatus").textContent = "";
  const list = filtered();
  $("#gachaNote").hidden = list.length > 0;
  if(list.length){
    $("#gachaSong").textContent = "推し曲ガチャ";
    $("#gachaMeta").textContent = "シングルは無料 ・ 10連は10pt ・ 100連は100pt";
  } else {
    $("#gachaSong").textContent = "—";
    $("#gachaMeta").textContent = "";
  }
  updateGachaPoints();
}
function openGacha(){
  $("#gachaModal").hidden = false;
  gachaResetToMenu();
}
function closeGacha(){
  const m = $("#gachaModal");
  if(!m || m.hidden) return;
  gachaStopSpin();
  gachaPendingTarget = null;
  gachaMultiPending = null;
  gachaSetSpinningUI(false);
  gachaBusy = false;
  gachaMultiSpinning = false;
  m.hidden = true;
  /* Back on the main screen, held rarities must already be current:
     re-render the list (whichever view is showing) and re-sync the
     immersive view if it is open underneath. */
  renderList(filtered());
  refreshRingRarity();
  if(immOpen) syncImmersive();
}
document.querySelectorAll("[data-close-gacha]").forEach(el=>el.addEventListener("click", closeGacha));
/* Instant skip: a click / tap anywhere on the gacha card that is
   NOT on a button or link (the close ×, 再生する, もう一度, the
   multi-draw buttons, result items…) cuts the spin short and
   lands on the already-decided result. After the result is shown
   gachaSkip() is a no-op, so ordinary clicks stay ordinary. */
(function(){
  const card = document.querySelector(".gacha-card");
  if(card){
    card.addEventListener("click", (e)=>{
      if(!(gachaBusy || gachaMultiSpinning)) return;
      if(e.target.closest("button, a, input, select, textarea, [role='button']")) return;
      if(e.target.closest("[data-close-gacha]")) return;
      gachaSkip();
    });
  }
  document.addEventListener("keydown", (e)=>{
    if(e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
    const m = $("#gachaModal");
    if(!m || m.hidden) return;
    if(!(gachaBusy || gachaMultiSpinning)) return;
    const t = e.target;
    if(t && t.closest && t.closest("button, a, input, select, textarea, [role='button'], [contenteditable]")) return;
    if(gachaSkip()) e.preventDefault();
  });
})();
$("#pGacha").addEventListener("click", openGacha);
/* One tap, one outcome: idle → start a draw; spinning → skip
   instantly to the settled result. The branch is decided by the
   state at click time, so a single tap can never both skip and
   start the next draw. */
$("#gachaSingle").addEventListener("click", ()=>{
  if(gachaBusy || gachaMultiSpinning){ gachaSkip(); return; }
  startGacha();
});
$("#gachaPlay").addEventListener("click", ()=>{
  const t = gachaResult && gachaResult.t;
  closeGacha();
  if(t) togglePlay(t);
});
$("#gachaCollection").addEventListener("click", ()=>{
  closeGacha();
  const b = document.querySelector('#viewSeg button[data-view="collection"]');
  if(b) b.click();
});
$("#gacha10").addEventListener("click", ()=>startMultiGacha(10));
$("#gacha100").addEventListener("click", ()=>startMultiGacha(100));
$("#gachaMultiClose").addEventListener("click", closeGacha);
$("#gachaMultiGrid").addEventListener("click", (e)=>{
  const btn = e.target.closest("[data-multi-title]");
  if(!btn) return;
  const t = btn.getAttribute("data-multi-title");
  closeGacha();
  if(t) selectSong(t, false);
});

