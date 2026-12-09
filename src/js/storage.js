/* ---------- storage (永続データの集約) ----------
   All localStorage / sessionStorage access goes through this module
   (CODING_RULES: 永続データは storage モジュール経由でのみ読み書きする).
   Keys and stored formats are versioned (…-v1) and must stay compatible:
   changing a format requires a migration, never a silent break, so that
   existing users keep their volume / collection / points / quiz bests /
   Spotify login. Every accessor is failure-tolerant: when storage is
   blocked (private mode etc.) reads fall back and writes are dropped,
   matching the previous per-call try/catch behaviour. */
const LS_VOL_KEY = "ky-volume-v1";
const LS_COL_KEY = "ky-gacha-collection-v1", LS_PT_KEY = "ky-gacha-duppoints-v1";
const LS_SP_CLIENT = "ky-spotify-client-v1";
const LS_SP_TOKENS = "ky-spotify-tokens-v1";
const LS_QUIZ_BEST = "ky-quiz-best-v1";
const LS_QUIZ_UNLOCK = "ky-quiz-unlock-v1";
const LS_QUIZ_SILENT = "ky-quiz-silent-v1";
const LS_SP_TRACKS = "ky-spotify-tracks-v1";
const LS_SP_PKCE = "ky-sp-pkce-v1";
function makeStore(getBacking){
  return {
    get(key){ try{ return getBacking().getItem(key); }catch(e){ return null; } },
    set(key, val){ try{ getBacking().setItem(key, val); }catch(e){} },
    remove(key){ try{ getBacking().removeItem(key); }catch(e){} },
    getJSON(key, fallback){
      try{
        const raw = getBacking().getItem(key);
        if(!raw) return fallback;
        const o = JSON.parse(raw);
        return (o && typeof o === "object") ? o : fallback;
      }catch(e){ return fallback; }
    },
    setJSON(key, val){ try{ getBacking().setItem(key, JSON.stringify(val)); }catch(e){} },
  };
}
const storage = Object.assign(makeStore(() => localStorage), {
  session: makeStore(() => sessionStorage),
});
