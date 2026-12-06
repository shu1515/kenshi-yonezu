/* ---------- init ---------- */
$("#statTotal").textContent = SONGS.length;
$("#statMv").textContent = SONGS.filter(s=>s.yt).length;
refresh();
selectSong("Lemon", false);
