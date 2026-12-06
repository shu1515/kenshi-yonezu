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

