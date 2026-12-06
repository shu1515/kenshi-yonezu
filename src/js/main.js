function detailText(s){
  const d = DETAILS[s.t];
  if(d && d.text) return d.text;
  if(s.rt==="album" && ALBUM_NOTE[s.r]) return ALBUM_NOTE[s.r];
  return "シングル『"+s.r+"』に収録されたカップリング曲。";
}
const featRank = new Map(FEATURED.map((t,i)=>[t,i]));
const $ = s => document.querySelector(s);
const grid = $("#grid"), ring = $("#ring"), viewport = $("#viewport");
const audio = $("#audio");
const state = { q:"", type:"all", release:"all", sort:"feat", mv:false, view:"grid", selected:null, playing:false };
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
/* Small stroke icons in the same pixel-chrome family, for the
   buttons that used to be text-only (Apple Music / 歌詞 / 詳細 /
   カード / MV / フルで聴く / もう一度). Meanings: note = music
   service, page = lyrics text, i = details, picture = share card,
   play-in-frame = MV, headphones = full listen, loop = again. */
const ICON_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18.2V6l10-2v11.7"/><circle cx="6.4" cy="18.2" r="2.6"/><circle cx="16.4" cy="15.7" r="2.6"/></svg>';
const ICON_LYRIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4"/><path d="M10 12.5h5M10 16h5"/></svg>';
const ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 11.2V16"/><path d="M12 7.8h.01"/></svg>';
const ICON_CARD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14"/><circle cx="9" cy="10" r="1.6"/><path d="m5 18.5 4.8-4.8 3 3 2.7-2.7 3.5 3.5"/></svg>';
const ICON_MV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13"/><path d="M10.3 9.3v5.4L15 12z" fill="currentColor" stroke="none"/></svg>';
const ICON_HEADPHONES = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 15v-2.2a7.5 7.5 0 0 1 15 0V15"/><rect x="3.2" y="13.8" width="4" height="6.7"/><rect x="16.8" y="13.8" width="4" height="6.7"/></svg>';
const ICON_AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20.2 3.4v4h-4"/></svg>';
/* Pixel star: the held (所持済み) mark everywhere — the badge on
   cards / sleeves / collection / detail / immersive, and the tag
   on ring discs. Filled blocks on a 15x13 grid so it sits with
   the dot UI; it takes currentColor (the badge's own muted tone,
   or the disc tag's paper tone), so it never fights レア gold
   or the エピック holo. */
const ICON_STAR = '<svg class="px-star" viewBox="0 0 15 13" fill="currentColor" aria-hidden="true"><rect x="6" y="0" width="3" height="3"/><rect x="5" y="3" width="5" height="1"/><rect x="3" y="4" width="9" height="1"/><rect x="1" y="5" width="13" height="1"/><rect x="2" y="6" width="11" height="1"/><rect x="4" y="7" width="7" height="1"/><rect x="5" y="8" width="5" height="1"/><rect x="4" y="9" width="3" height="2"/><rect x="8" y="9" width="3" height="2"/><rect x="3" y="11" width="3" height="2"/><rect x="9" y="11" width="3" height="2"/></svg>';
/* ---------- held rarity (ガチャの所持レアリティ) ---------- */
/* The collection map (title -> best rank 1/2/3) is loaded in the
   gacha section below; these helpers are only *called* at render
   time, after that load has run. One source of truth for how a
   held rank dresses a card / sleeve / disc, shared by the grid,
   the shelf, the collection, the immersive view and the detail
   modal: rank 3 = エピック (holo), 2 = レア (gold), 1 = ノーマル
   (just the small 所持済み badge), 0 = unowned (no dressing). */
function heldRank(title){ return collection[title] || 0; }
function rarClsFor(rank){ return rank===3 ? " rar-epic" : rank===2 ? " rar-rare" : ""; }
function rarBadgeHtml(rank){
  if(rank===3) return '<span class="rar-badge sm r-epic">エピック</span>';
  if(rank===2) return '<span class="rar-badge sm r-rare">レア</span>';
  if(rank===1) return '<span class="rar-badge sm r-normal">' + ICON_STAR + '所持済み</span>';
  return "";
}
function artUrl(s, size){ return s.art.replace("600x600bb.jpg", size+"x"+size+"bb.jpg"); }
/* Hi-res jacket fallback: if an enlarged jacket URL fails, fall back to the 600px original. */
document.addEventListener("error", e=>{
  const t = e.target;
  if(t && t.tagName==="IMG" && t.dataset.hi && !t.dataset.fb){
    t.dataset.fb = "1";
    t.src = t.src.replace(/\/\d+x\d+bb\.jpg$/, "/600x600bb.jpg");
  }
}, true);

function fmtDur(ms){ if(!ms) return ""; const s=Math.round(ms/1000); return Math.floor(s/60)+":"+String(s%60).padStart(2,"0"); }
function ytUrl(s){ return s.yt ? "https://www.youtube.com/watch?v="+s.yt : null; }

function sortSongs(list){
  if(state.sort==="new") list.sort((a,b)=>b.y-a.y || a.t.localeCompare(b.t,"ja"));
  else if(state.sort==="old") list.sort((a,b)=>a.y-b.y || a.t.localeCompare(b.t,"ja"));
  else if(state.sort==="title") list.sort((a,b)=>a.t.localeCompare(b.t,"ja"));
  else list.sort((a,b)=>{
    const ra = featRank.has(a.t)?featRank.get(a.t):999, rb = featRank.has(b.t)?featRank.get(b.t):999;
    return ra-rb || b.y-a.y;
  });
  return list;
}
function filtered(){
  let list = SONGS.filter(s=>{
    if(state.mv && !s.yt) return false;
    if(state.type!=="all" && s.rt!==state.type) return false;
    if(state.release!=="all" && s.r!==state.release) return false;
    if(state.q && s.t.toLowerCase().indexOf(state.q.toLowerCase())===-1 && s.r.toLowerCase().indexOf(state.q.toLowerCase())===-1) return false;
    return true;
  });
  return sortSongs(list);
}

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
const LS_VOL_KEY = "ky-volume-v1";
let volPct = 100, volMuted = false;
try{
  const rawV = localStorage.getItem(LS_VOL_KEY);
  if(rawV){ const o = JSON.parse(rawV); if(o && typeof o === "object"){
    if(typeof o.v === "number" && isFinite(o.v)) volPct = Math.min(100, Math.max(0, Math.round(o.v)));
    volMuted = !!o.m;
  } }
}catch(e){ /* storage blocked (private mode etc.): run at the default level */ }
function saveVolume(){ try{ localStorage.setItem(LS_VOL_KEY, JSON.stringify({ v:volPct, m:volMuted })); }catch(e){} }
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
const LS_COL_KEY = "ky-gacha-collection-v1", LS_PT_KEY = "ky-gacha-duppoints-v1";
let collection = {}, dupPoints = 0;
try{
  const rawC = localStorage.getItem(LS_COL_KEY);
  if(rawC){ const o = JSON.parse(rawC); if(o && typeof o==="object" && !Array.isArray(o)) collection = o; }
  const rawP = parseInt(localStorage.getItem(LS_PT_KEY), 10);
  if(!isNaN(rawP) && rawP >= 0) dupPoints = rawP;
}catch(e){ /* storage blocked (private mode etc.): play on in-memory */ }
function saveCollection(){ try{ localStorage.setItem(LS_COL_KEY, JSON.stringify(collection)); }catch(e){} }
function savePoints(){ try{ localStorage.setItem(LS_PT_KEY, String(dupPoints)); }catch(e){} }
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
const LS_SP_CLIENT = "ky-spotify-client-v1";
const LS_SP_TOKENS = "ky-spotify-tokens-v1";
const LS_QUIZ_BEST = "ky-quiz-best-v1";
const LS_SP_TRACKS = "ky-spotify-tracks-v1";
const QUIZ_DIFFS = { easy:{ label:"かんたん", sec:5 }, normal:{ label:"ふつう", sec:2 }, hard:{ label:"むずかしい", sec:0.5 } };
let quizBest = { easy:0, normal:0, hard:0 };
try{
  const rawB = localStorage.getItem(LS_QUIZ_BEST);
  if(rawB){ const o = JSON.parse(rawB); if(o) ["easy","normal","hard"].forEach(k=>{ if(typeof o[k] === "number" && isFinite(o[k])) quizBest[k] = Math.max(0, Math.floor(o[k])); }); }
}catch(e){ /* storage blocked: bests live for this session only */ }
function saveQuizBest(){ try{ localStorage.setItem(LS_QUIZ_BEST, JSON.stringify(quizBest)); }catch(e){} }
function spClientId(){ try{ return (localStorage.getItem(LS_SP_CLIENT) || "").trim(); }catch(e){ return ""; } }
function spSaveClientId(v){ try{ if(v) localStorage.setItem(LS_SP_CLIENT, v); else localStorage.removeItem(LS_SP_CLIENT); }catch(e){} }
function spTokens(){ try{ const raw = localStorage.getItem(LS_SP_TOKENS); if(!raw) return null; const o = JSON.parse(raw); return (o && o.a) ? o : null; }catch(e){ return null; } }
function spSaveTokens(t){ try{ if(t) localStorage.setItem(LS_SP_TOKENS, JSON.stringify(t)); else localStorage.removeItem(LS_SP_TOKENS); }catch(e){} }
function spRedirectUri(){ return location.origin + location.pathname; }
function spTrackCache(){ try{ const raw = localStorage.getItem(LS_SP_TRACKS); const o = raw ? JSON.parse(raw) : null; return (o && typeof o === "object") ? o : {}; }catch(e){ return {}; } }
function spSaveTrackCache(c){ try{ localStorage.setItem(LS_SP_TRACKS, JSON.stringify(c)); }catch(e){} }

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
  try{ sessionStorage.setItem("ky-sp-pkce-v1", JSON.stringify({ v:verifier, s:st })); }catch(e){}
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
  try{ pkce = JSON.parse(sessionStorage.getItem("ky-sp-pkce-v1") || "null"); sessionStorage.removeItem("ky-sp-pkce-v1"); }catch(e){}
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
  if(spDeviceId){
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
    verdict.textContent = "正解！ " + quiz.streak + "問連続正解" + (newBest ? "（ベスト記録更新！）" : "");
    verdict.className = "quiz-verdict ok";
    $("#quizRunEnd").textContent = "";
    $("#quizNext").hidden = false;
    $("#quizBackSetup").hidden = true;
    $("#quizPStat").textContent = "";
  } else {
    verdict.textContent = "残念…不正解";
    verdict.className = "quiz-verdict";
    $("#quizRunEnd").textContent = "記録は " + quiz.streak + "問連続正解 でした（" + QUIZ_DIFFS[quiz.diff].label + "のベストは " + quizBest[quiz.diff] + "問）";
    $("#quizNext").hidden = true;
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
$("#quizNext").addEventListener("click", ()=>{ quizNextQuestion(); });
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
  try{ const p = JSON.parse(sessionStorage.getItem("ky-sp-pkce-v1") || "null"); if(p) savedState = p.s; }catch(e){}
  if(savedState && st && savedState !== st){
    try{ sessionStorage.removeItem("ky-sp-pkce-v1"); }catch(e){}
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

/* ---------- init ---------- */
$("#statTotal").textContent = SONGS.length;
$("#statMv").textContent = SONGS.filter(s=>s.yt).length;
refresh();
selectSong("Lemon", false);
