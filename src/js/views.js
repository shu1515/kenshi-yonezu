/* ---------- release select ---------- */
(function(){
  const sel = $("#releaseSel");
  const albums = ["diorama","YANKEE","Bremen","BOOTLEG","STRAY SHEEP","LOST CORNER"];
  const singles = [...new Set(SONGS.filter(s=>s.rt==="single").map(s=>s.r))].sort();
  let html = '<option value="all">すべての作品</option>';
  html += '<optgroup label="アルバム">' + albums.filter(a=>SONGS.some(s=>s.r===a)).map(a=>'<option value="'+a+'">'+a+'</option>').join("") + '</optgroup>';
  html += '<optgroup label="シングル">' + singles.map(a=>'<option value="'+a+'">'+a+'</option>').join("") + '</optgroup>';
  sel.innerHTML = html;
})();

/* ---------- grid ---------- */
function renderGrid(list){
  grid.innerHTML = list.map(s=>{
    const sel = state.selected===s.t ? " selected":"";
    const playing = state.selected===s.t && state.playing ? " playing":"";
    const yt = ytUrl(s);
    const rank = heldRank(s.t);
    return '<article class="card'+sel+rarClsFor(rank)+'">' +
      '<button type="button" class="vinyl'+playing+'" data-select="'+escapeHtml(s.t)+'" style="--tint:'+(s.c||"#3a3a40")+'" aria-label="'+escapeHtml(s.t)+' を選択して試聴">' +
        '<span class="rec-in"><img class="rec-label" loading="lazy" data-hi="1" src="'+artUrl(s,1200)+'" alt="'+escapeHtml(s.r)+' のジャケット" /><span class="hole"></span></span>' +
        (rank===3 ? '<span class="holo-fx" aria-hidden="true"></span>' : '') +
      '</button>' +
      '<h3>'+escapeHtml(s.t)+'</h3>' +
      '<div class="meta">'+escapeHtml(s.r)+' ・ '+s.y+'年<span class="tag">'+(s.rt==="album"?"アルバム":"シングル")+'</span></div>' +
      (rank ? '<div class="card-rar">'+rarBadgeHtml(rank)+'</div>' : '') +
      '<div class="acts">' +
        '<button type="button" class="mini play'+(state.selected===s.t&&state.playing?" on":"")+'" data-play="'+escapeHtml(s.t)+'">'+(state.selected===s.t&&state.playing?ICON_PAUSE+"<span>停止</span>":ICON_PLAY+"<span>試聴</span>")+'</button>' +
        (yt ? '<a class="mini yt" href="'+yt+'" target="_blank" rel="noopener">'+ICON_MV+'<span>MV</span></a>' : '') +
        '<a class="mini" href="'+s.apple+'" target="_blank" rel="noopener">'+ICON_NOTE+'<span>Apple Music</span></a>' +
        '<button type="button" class="mini" data-detail="'+escapeHtml(s.t)+'">'+ICON_INFO+'<span>詳細</span></button>' +
      '</div></article>';
  }).join("");
  $("#empty").hidden = list.length>0;
  $("#countLine").innerHTML = "<b>"+list.length+"</b> 曲を表示中（全"+SONGS.length+"曲）";
}

/* ---------- timeline view (grouped by release year) ---------- */
/* The year groups follow the active sort, like every other view:
   古い順 puts the oldest year first, タイトル順 keeps the groups in
   the order their songs first appear in the sorted list, and
   新しい順 / おすすめ順 keep the newest year first. Rows inside a
   year already follow filtered()'s order. (This used to hard-code
   newest-year-first, so changing the sort in 年表 view did nothing.) */
function renderTimeline(list){
  const tl = $("#timeline");
  let years;
  if(state.sort==="old") years = [...new Set(list.map(s=>s.y))].sort((a,b)=>a-b);
  else if(state.sort==="title") years = [...new Set(list.map(s=>s.y))];
  else years = [...new Set(list.map(s=>s.y))].sort((a,b)=>b-a);
  tl.innerHTML = years.map(y=>{
    const songs = list.filter(s=>s.y===y);
    return '<div class="tl-year"><h3>'+y+'年<span class="tl-count">'+songs.length+'曲</span></h3><div class="tl-rows">' +
      songs.map(s=>{
        const sel = state.selected===s.t;
        const playing = sel && state.playing;
        const d = DETAILS[s.t];
        return '<div class="tl-row'+(sel?" selected":"")+'">' +
          '<button type="button" class="vinyl'+(playing?" playing":"")+'" data-select="'+escapeHtml(s.t)+'" style="--tint:'+(s.c||"#3a3a40")+'" aria-label="'+escapeHtml(s.t)+' を選択して試聴">' +
            '<span class="rec-in"><img class="rec-label" loading="lazy" data-hi="1" src="'+artUrl(s,600)+'" alt="" /><span class="hole"></span></span></button>' +
          '<div class="tl-main"><div class="tl-title">'+escapeHtml(s.t)+'</div>' +
          '<div class="tl-meta">'+escapeHtml(s.r)+(d&&d.tie ? ' ・ '+escapeHtml(d.tie) : '')+'</div></div>' +
          '<div class="tl-acts">' +
            '<button type="button" class="mini play'+(playing?" on":"")+'" data-play="'+escapeHtml(s.t)+'">'+(playing?ICON_PAUSE+"<span>停止</span>":ICON_PLAY+"<span>試聴</span>")+'</button>' +
            '<button type="button" class="mini" data-detail="'+escapeHtml(s.t)+'">'+ICON_INFO+'<span>詳細</span></button>' +
          '</div></div>';
      }).join("") + '</div></div>';
  }).join("");
  $("#empty").hidden = list.length>0;
  $("#countLine").innerHTML = "<b>"+list.length+"</b> 曲を表示中（全"+SONGS.length+"曲）";
}
/* ---------- record shelf view (sleeves in a row, disc slides out) ---------- */
function renderShelf(list){
  const shelf = $("#shelf");
  shelf.innerHTML = list.map(s=>{
    const sel = state.selected===s.t;
    const playing = sel && state.playing;
    const rank = heldRank(s.t);
    return '<div class="shelf-item'+(sel?" selected":"")+rarClsFor(rank)+'">' +
      '<div class="shelf-sleeve-wrap">' +
        '<button type="button" class="shelf-disc vinyl'+(playing?" playing":"")+'" data-select="'+escapeHtml(s.t)+'" style="--tint:'+(s.c||"#3a3a40")+'" aria-label="'+escapeHtml(s.t)+' を選択して試聴" tabindex="-1">' +
          '<span class="rec-in"><img class="rec-label" loading="lazy" data-hi="1" src="'+artUrl(s,600)+'" alt="" /><span class="hole"></span></span>' +
          (rank===3 ? '<span class="holo-fx" aria-hidden="true"></span>' : '') +
        '</button>' +
        '<button type="button" class="shelf-sleeve" data-select="'+escapeHtml(s.t)+'" aria-label="'+escapeHtml(s.t)+' を選択して試聴">' +
          '<img loading="lazy" data-hi="1" src="'+artUrl(s,600)+'" alt="'+escapeHtml(s.r)+' のジャケット" />' +
          (rank===3 ? '<span class="holo-sleeve" aria-hidden="true"></span>' : '') +
        '</button>' +
      '</div>' +
      '<div class="shelf-title">'+escapeHtml(s.t)+'</div>' +
      '<div class="shelf-meta">'+escapeHtml(s.r)+' ・ '+s.y+'年</div>' +
      (rank ? '<div class="shelf-rar">'+rarBadgeHtml(rank)+'</div>' : '') +
      '<div class="shelf-acts">' +
        '<button type="button" class="mini play'+(playing?" on":"")+'" data-play="'+escapeHtml(s.t)+'">'+(playing?ICON_PAUSE+"<span>停止</span>":ICON_PLAY+"<span>試聴</span>")+'</button>' +
        '<button type="button" class="mini" data-detail="'+escapeHtml(s.t)+'">'+ICON_INFO+'<span>詳細</span></button>' +
      '</div></div>';
  }).join("");
  $("#empty").hidden = list.length>0;
  $("#countLine").innerHTML = "<b>"+list.length+"</b> 曲を表示中（全"+SONGS.length+"曲）";
  /* When the selection arrived from elsewhere (ring, player, continuous
     playback), scroll the row just enough to bring the selected sleeve
     into view — moving only the shelf, never the page. A sleeve the
     user just tapped is already visible, so nothing jumps. */
  const selEl = shelf.querySelector(".shelf-item.selected");
  if(selEl){
    const sl = shelf.scrollLeft, sw = shelf.clientWidth;
    if(selEl.offsetLeft < sl + 4 || selEl.offsetLeft + selEl.offsetWidth > sl + sw - 4){
      shelf.scrollLeft = Math.max(0, selEl.offsetLeft - sw/2 + selEl.offsetWidth/2);
    }
  }
}
/* ---------- collection view (ガチャで出た曲の図鑑) ---------- */
/* All 119 songs, always — search / filters do not narrow this view.
   Each card wears the best rarity the gacha has awarded that song
   (collection[title] = rank 1 ノーマル / 2 レア / 3 エピック, kept in
   the gacha section below). Progress counts cascade downward: a
   song held at エピック also counts toward レア and ノーマル.
   Unowned songs show a greyed, silhouetted jacket with the title
   hidden, and carry no buttons. Owned cards behave exactly like
   grid cards (select / play / detail via the shared handlers). */
function renderCollection(){
  const total = SONGS.length;
  const counts = [0,0,0]; /* [ノーマル, レア, エピック] with cascade */
  SONGS.forEach(s=>{
    const b = collection[s.t] || 0;
    for(let r=0;r<3;r++){ if(b >= r+1) counts[r]++; }
  });
  $("#colProgress").innerHTML =
    '<span class="col-chip">ノーマル <b>'+counts[0]+'</b>/'+total+'</span>' +
    '<span class="col-chip r-rare">レア <b>'+counts[1]+'</b>/'+total+'</span>' +
    '<span class="col-chip r-epic">エピック <b>'+counts[2]+'</b>/'+total+'</span>';
  $("#colPoints").textContent = dupPoints;
  const list = sortSongs(SONGS.slice());
  $("#colGrid").innerHTML = list.map(s=>{
    const best = collection[s.t] || 0;
    if(!best){
      return '<article class="card unowned">' +
        '<div class="vinyl" style="--tint:#3a3a40" aria-hidden="true">' +
          '<span class="rec-in"><img class="rec-label" loading="lazy" data-hi="1" src="'+artUrl(s,600)+'" alt="" /><span class="hole"></span></span></div>' +
        '<h3>？？？</h3>' +
        '<div class="meta">まだ出ていない曲</div>' +
        '<div class="card-rar"></div></article>';
    }
    const sel = state.selected===s.t ? " selected":"";
    const playing = state.selected===s.t && state.playing ? " playing":"";
    const rarCls = rarClsFor(best);
    const rarBadge = rarBadgeHtml(best);
    const yt = ytUrl(s);
    return '<article class="card'+sel+rarCls+'">' +
      '<button type="button" class="vinyl'+playing+'" data-select="'+escapeHtml(s.t)+'" style="--tint:'+(s.c||"#3a3a40")+'" aria-label="'+escapeHtml(s.t)+' を選択して試聴">' +
        '<span class="rec-in"><img class="rec-label" loading="lazy" data-hi="1" src="'+artUrl(s,1200)+'" alt="'+escapeHtml(s.r)+' のジャケット" /><span class="hole"></span></span>' +
        (best===3 ? '<span class="holo-fx" aria-hidden="true"></span>' : '') +
      '</button>' +
      '<h3>'+escapeHtml(s.t)+'</h3>' +
      '<div class="meta">'+escapeHtml(s.r)+' ・ '+s.y+'年<span class="tag">'+(s.rt==="album"?"アルバム":"シングル")+'</span></div>' +
      '<div class="card-rar">'+rarBadge+'</div>' +
      '<div class="acts">' +
        '<button type="button" class="mini play'+(state.selected===s.t&&state.playing?" on":"")+'" data-play="'+escapeHtml(s.t)+'">'+(state.selected===s.t&&state.playing?ICON_PAUSE+"<span>停止</span>":ICON_PLAY+"<span>試聴</span>")+'</button>' +
        (yt ? '<a class="mini yt" href="'+yt+'" target="_blank" rel="noopener">'+ICON_MV+'<span>MV</span></a>' : '') +
        '<button type="button" class="mini" data-detail="'+escapeHtml(s.t)+'">'+ICON_INFO+'<span>詳細</span></button>' +
      '</div></article>';
  }).join("");
  $("#empty").hidden = true;
  $("#countLine").innerHTML = "コレクション <b>"+counts[0]+"</b> / "+total+" 曲所持";
}
function renderList(list){
  const view = state.view;
  /* Toggle via the hidden property: the timeline/shelf elements carry
     the hidden attribute in the markup, and clearing an inline display
     style never removes it — the old style.display toggling left the
     timeline display:none forever while hiding the grid, so switching
     to 年表 showed nothing at all. */
  $("#grid").hidden = view!=="grid";
  $("#timeline").hidden = view!=="timeline";
  $("#shelf").hidden = view!=="shelf";
  $("#collection").hidden = view!=="collection";
  if(view==="timeline") renderTimeline(list);
  else if(view==="shelf") renderShelf(list);
  else if(view==="collection") renderCollection();
  else renderGrid(list);
}
function escapeHtml(str){ return String(str).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

/* ---------- ring carousel (virtualised) ---------- */
/* Only slotCount disc elements ever exist, but their contents are
   recycled as the ring turns: each slot displays the song sitting at
   its angular offset from the front, so turning far enough reaches
   every song in the filtered list (and loops back to the top). A
   slot's song only ever changes while that slot is at the very back
   of the ring, where it is hidden, so the swap is never seen. */
let ringSongs = [], slotSong = [], slotRank = [], slotCount = 0, rotation = 0, stepAngle = 0;
function calcRadius(n){
  if(n<2) return 200;
  const discPx = window.innerWidth<=560 ? 84 : 152;
  const half = discPx/2 + 8;
  const base = half/Math.tan(Math.PI/n);
  /* Fit the whole ring inside the viewport using the exact formula the
     renderer paints with (see applyRotation): a disc at angle t is drawn
     centred at dx = R·sin(t)·sc with scale sc = persp/(persp − R·cos(t)),
     so its painted half-width is (discPx/2)·sc·|cos(t)| and its painted
     half-height is (discPx/2)·sc. Measure that real extent — disc edge
     plus the front outline — for every angle, and shrink R until the
     widest and tallest projections both fit inside the viewport. The
     old centre-only estimate let the discs' edges spill past the stage
     and get clipped at the top and sides. */
  const persp = 1500;
  const halfW = Math.max(70, viewport.clientWidth/2 - 10);
  const halfH = Math.max(90, viewport.clientHeight/2 - 10);
  const extent = rad => {
    let mx = 0, my = 0;
    for(let d=0; d<=90; d+=3){
      const t = d*Math.PI/180, c = Math.cos(t), s = Math.sin(t);
      const sc = persp/(persp - rad*c);
      const ex = Math.abs(rad*s*sc) + (discPx/2 + 7)*sc*c;
      const ey = (discPx/2 + 7)*sc;
      if(ex > mx) mx = ex;
      if(ey > my) my = ey;
    }
    return [mx, my];
  };
  let r = base;
  while(r > 50){
    const e = extent(r);
    if(e[0] <= halfW && e[1] <= halfH) break;
    r -= 4;
  }
  return Math.round(r);
}
function renderRing(list){
  /* Phones now run 14 slots at 84px — double the old 7 — so seven
     discs show at once (front, ±26°, ±51°, ±77°) instead of three.
     At phone widths the ±77° discs are thin slivers whose centres
     would sit under their ±51° neighbours in the usual front-on-top
     stacking, so on phones the side stacking runs the other way
     (see applyRotation): each disc paints above the neighbour one
     step closer to the front, which leaves every visible disc's
     centre uncovered and tappable at any phone width (verified
     geometrically for 320–430px viewports; the front disc still
     paints at ~92px, close to the old 104px). The slots are
     virtualised (see applyRotation), so every song in the list is
     still reachable by turning the ring — the discs are recycled,
     the songs are not limited to the slot count. */
  ringSongs = list;
  const len = ringSongs.length;
  slotCount = Math.min(len, window.innerWidth<=560 ? 14 : 36);
  slotSong = [];
  slotRank = [];
  ring.innerHTML = "";
  if(!len){ $("#frontTitle").textContent="—"; $("#frontMeta").textContent=""; $("#frontActions").innerHTML=""; return; }
  stepAngle = 360/slotCount;
  for(let i=0;i<slotCount;i++){
    const b = document.createElement("button");
    b.type="button"; b.className="disc"; b.dataset.idx=i;
    b.innerHTML = '<span class="rec-in"><img class="rec-label" data-hi="1" alt="" draggable="false" /><span class="hole"></span></span>';
    ring.appendChild(b);
    slotSong.push(-1);
    slotRank.push(-1);
  }
  // keep selected song in front if present
  const si = ringSongs.findIndex(s=>s.t===state.selected);
  rotation = si>=0 ? -si*stepAngle : 0;
  applyRotation(false);
}
/* Held rarity on a ring slot (円盤セレクターのレアリティ): the
   slot's song decides the dressing — rank 2 gets the .rar-rare
   gold rim, rank 3 the .rar-epic rim plus a .holo-fx film child,
   rank 1 a small pixel-star tag (.disc-held), rank 0 nothing. Slots are
   recycled as the ring turns, so this runs whenever a slot's song
   changes (from applyRotation) and again for every slot after a
   gacha settlement changes the collection (refreshRingRarity). */
function paintSlotRarity(i){
  const d = ring.children[i]; if(!d) return;
  const si = slotSong[i]; if(si == null || si < 0) return;
  const sng = ringSongs[si]; if(!sng) return;
  const rank = heldRank(sng.t);
  if(slotRank[i] === rank) return;
  slotRank[i] = rank;
  d.classList.toggle("rar-rare", rank === 2);
  d.classList.toggle("rar-epic", rank === 3);
  let holo = d.querySelector(".holo-fx");
  if(rank === 3 && !holo){
    holo = document.createElement("span");
    holo.className = "holo-fx";
    holo.setAttribute("aria-hidden", "true");
    d.appendChild(holo);
  } else if(rank !== 3 && holo){ holo.remove(); }
  let held = d.querySelector(".disc-held");
  if(rank === 1 && !held){
    held = document.createElement("span");
    held.className = "disc-held";
    held.setAttribute("aria-hidden", "true");
    held.innerHTML = ICON_STAR;
    d.appendChild(held);
  } else if(rank !== 1 && held){ held.remove(); }
}
function refreshRingRarity(){
  for(let i = 0; i < slotCount; i++) paintSlotRarity(i);
}
function applyRotation(animate){
  const n = slotCount, len = ringSongs.length; if(!n || !len) return;
  const discs = ring.children;
  const rad = calcRadius(n);
  const persp = 1500;
  /* Continuous step counter: how many songs the ring has turned past
     the front. Both the front slot and the front song derive from it,
     so the counter runs over the whole list, not just the slots. */
  const base = Math.round(-rotation/stepAngle);
  const frontSlot = ((base % n) + n) % n;
  for(let i=0;i<n;i++){
    /* The song this slot shows is the one at the slot's signed
       step-distance from the front. When base advances by one, every
       slot keeps its song except the one at the very back, whose
       distance wraps from -n/2 to +n/2 — and that slot is hidden at
       exactly that moment, so the jacket swap is never visible. */
    let d = (((i - base) % n) + n) % n;
    if(d > n/2) d -= n;
    const si = (((base + d) % len) + len) % len;
    const sng = ringSongs[si];
    if(slotSong[i] !== si){
      slotSong[i] = si;
      discs[i].style.setProperty("--tint", sng.c || "#3a3a40");
      discs[i].setAttribute("aria-label", sng.t);
      discs[i].dataset.title = sng.t;
      const img = discs[i].querySelector(".rec-label");
      if(img) img.src = artUrl(sng, 1200);
      discs[i].classList.toggle("playing", state.playing && sng.t === state.selected);
      paintSlotRarity(i);
    }
    const ang = ((i*stepAngle + rotation) % 360 + 360) % 360;
    const t = ang*Math.PI/180;
    const facing = Math.cos(t);
    /* Flat 2D projection of the ring (no preserve-3d): each disc is
       placed, scaled and foreshortened from its angle, so stacking is
       governed by the z-index below instead of 3D plane intersections
       slicing the front disc's edges off behind its neighbours. */
    const sc = persp/(persp - rad*facing);
    const dx = rad*Math.sin(t)*sc;
    discs[i].style.transform = "translate(-50%,-50%) translateX("+dx.toFixed(1)+"px) scale("+sc.toFixed(4)+") scaleX("+Math.max(Math.abs(facing),0.02).toFixed(4)+")";
    if(facing < -0.05){ discs[i].style.visibility="hidden"; discs[i].style.pointerEvents="none"; discs[i].disabled=true; discs[i].setAttribute("aria-hidden","true"); }
    else { discs[i].style.visibility="visible"; discs[i].style.pointerEvents="auto"; discs[i].disabled=false; discs[i].removeAttribute("aria-hidden"); }
    discs[i].style.opacity = "1";
    discs[i].style.filter = facing < 0.35 ? "brightness(.6)" : "none";
    /* Stacking follows the rotation: whichever disc is nearest the
       front right now paints above all the others, and the disc sitting
       at the centre gets the topmost z-index of all. The playing record
       stacks next, below only the centre disc.
       Phones run the side stacking the other way round (front disc and
       playing record still on top): with 14 slots the outermost discs
       (±77°) are thin slivers whose centres the ±51° discs would cover
       under front-on-top stacking, leaving them visible but untappable.
       Painting each phone disc above the neighbour one step nearer the
       front keeps every visible disc's centre clear instead — the
       overlap itself stays, as a carousel's should. */
    let z = Math.round(facing*1000)+1000;
    if(window.innerWidth<=560 && facing > 0) z = 2000 - Math.round(facing*1000);
    if(state.playing && sng.t === state.selected && i !== frontSlot) z = 2500;
    if(i === frontSlot) z = 3000;
    discs[i].style.zIndex = String(z);
    discs[i].classList.toggle("is-front", i === frontSlot);
  }
  const s = ringSongs[((base % len) + len) % len];
  $("#frontTitle").textContent = s.t;
  $("#frontMeta").textContent = s.r + " ・ " + s.y + "年 ・ " + (s.rt==="album"?"アルバム収録":"シングル") + (fmtDur(s.ms)?" ・ "+fmtDur(s.ms):"");
  const yt = ytUrl(s);
  $("#frontActions").innerHTML =
    '<button type="button" class="btn primary" id="frontPlay" data-ftitle="'+escapeHtml(s.t)+'">'+(state.selected===s.t&&state.playing?ICON_PAUSE+"<span>試聴を止める</span>":ICON_PLAY+"<span>試聴する</span>")+'</button>' +
    (yt ? '<a class="btn" href="'+yt+'" target="_blank" rel="noopener">'+ICON_MV+'<span>YouTubeでMVを見る</span></a>'
        : '<a class="btn" href="'+s.apple+'" target="_blank" rel="noopener">'+ICON_NOTE+'<span>Apple Musicで聴く</span></a>') +
    (yt ? '<a class="btn" href="'+s.apple+'" target="_blank" rel="noopener">'+ICON_NOTE+'<span>Apple Music</span></a>' : '') +
    '<button type="button" class="btn" id="frontLyric">'+ICON_LYRIC+'<span>歌詞</span></button>' +
    '<button type="button" class="btn" id="frontDetail">'+ICON_INFO+'<span>詳細</span></button>' +
    '<button type="button" class="btn" id="frontFull" aria-expanded="'+(fullOpen?"true":"false")+'">'+ICON_HEADPHONES+'<span>フルで聴く（Apple Music）</span></button>';
  const fp = $("#frontPlay");
  if(fp) fp.addEventListener("click", ()=>togglePlay(s.t));
  const fl = $("#frontLyric");
  if(fl) fl.addEventListener("click", ()=>openLyrics(s));
  const fd = $("#frontDetail");
  if(fd) fd.addEventListener("click", ()=>openDetail(s));
  const ff = $("#frontFull");
  if(ff) ff.addEventListener("click", toggleFullPanel);
}
/* Rotate the ring so the selected song's disc sits at the front. Used when
   a song is selected and whenever playback starts, so the playing record
   is the front-most one.
   The slots are virtualised: applyRotation derives the front song from the
   continuous step counter base = -rotation/stepAngle as ringSongs[base mod
   len], so rotation must satisfy base ≡ (selected index) (mod len) — not
   merely point the right slot forward. Snapping by the shortest *angle*
   (mod 360°) only fixes base mod slotCount, which lands the centre slot on
   a different song whenever the selected index is more than half a ring
   away. Instead move base by the shortest distance in *song steps*: the
   base nearest the current one that is congruent to the selected index
   modulo len. Rotation may travel past a full turn; that is fine, the
   slots recycle as it goes and the selected song ends up exactly at the
   centre slot, in step with the player. */
function bringSelectedToFront(){
  if(!ringSongs.length || !stepAngle) return;
  const len = ringSongs.length;
  const i = ringSongs.findIndex(s=>s.t===state.selected); if(i<0) return;
  const base = Math.round(-rotation/stepAngle);
  let delta = (((i - base) % len) + len) % len;
  if(delta > len/2) delta -= len;
  if(delta) rotation = -(base + delta)*stepAngle;
  applyRotation(false);
}
/* drag */
(function(){
  let dragging=false, startX=0, startRot=0, moved=0, vel=0, lastX=0, lastT=0, raf=null;
  viewport.addEventListener("pointerdown", e=>{
    dragging=true; moved=0; startX=e.clientX; lastX=e.clientX; lastT=Date.now(); startRot=rotation; vel=0;
    viewport.setPointerCapture(e.pointerId);
    if(raf) cancelAnimationFrame(raf);
  });
  viewport.addEventListener("pointermove", e=>{
    if(!dragging) return;
    const dx = e.clientX - startX; moved = Math.max(moved, Math.abs(dx));
    const now = Date.now(); const dt = Math.max(1, now-lastT);
    vel = (e.clientX-lastX)/dt; lastX=e.clientX; lastT=now;
    rotation = startRot + dx*0.28;
    applyRotation(false);
  });
  function end(){
    if(!dragging) return; dragging=false;
    // inertia + snap
    let v = vel*16*0.28;
    function tick(){
      rotation += v; v *= 0.93;
      if(Math.abs(v) > 0.4){ applyRotation(false); raf=requestAnimationFrame(tick); }
      else { snap(); }
    }
    function snap(){
      if(stepAngle){ rotation = Math.round(rotation/stepAngle)*stepAngle; }
      applyRotation(true);
    }
    if(Math.abs(v)>0.6) tick(); else snap();
  }
  viewport.addEventListener("pointerup", end);
  viewport.addEventListener("pointercancel", end);
  viewport.addEventListener("click", e=>{
    if(moved>8) return;
    const d = e.target.closest(".disc"); if(!d) return;
    if(!slotCount) return;
    const title = d.dataset.title; if(!title) return;
    const i = +d.dataset.idx;
    const target = -i*stepAngle;
    let diff = ((target - rotation) % 360 + 540) % 360 - 180;
    rotation += diff;
    applyRotation(true);
    selectSong(title, false);
  });
  $("#prevBtn").addEventListener("click", ()=>{ rotation += stepAngle; applyRotation(true); syncFrontToPlayer(); });
  $("#nextBtn").addEventListener("click", ()=>{ rotation -= stepAngle; applyRotation(true); syncFrontToPlayer(); });
})();
function syncFrontToPlayer(){
  const len = ringSongs.length; if(!len || !stepAngle) return;
  const base = Math.round(-rotation/stepAngle);
  selectSong(ringSongs[((base % len) + len) % len].t, false);
}

