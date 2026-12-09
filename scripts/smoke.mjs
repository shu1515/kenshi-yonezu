// Smoke test for the built site (CODING_RULES #7).
// Usage: node scripts/smoke.mjs
// Checks, without a browser:
//   1. build reproducibility — rebuilding from src/ changes nothing
//   2. every src JS file parses (node --check)
//   3. the built index.html carries the full song data (119 songs)
//   4. key elements / markers for every feature are present
//   5. all localStorage access in the built JS goes through storage.js
//      (no direct localStorage/sessionStorage calls outside comments)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
let failures = 0;
const check = (ok, label) => {
  console.log((ok ? "ok   " : "FAIL ") + label);
  if (!ok) failures++;
};

// 1. build reproducibility
const before = readFileSync(join(root, "index.html"));
execFileSync("node", [join(root, "build.mjs")], { stdio: "pipe" });
const after = readFileSync(join(root, "index.html"));
check(sha(before) === sha(after), "build is reproducible (index.html unchanged)");

// 2. syntax of every source JS file
const jsFiles = [
  ...readdirSync(join(root, "src/js")).map((f) => "src/js/" + f),
  "src/data/songs.js",
  "build.mjs",
];
for (const f of jsFiles) {
  try {
    execFileSync("node", ["--check", join(root, f)], { stdio: "pipe" });
    check(true, "syntax " + f);
  } catch {
    check(false, "syntax " + f);
  }
}

// 3. song data
const html = after.toString("utf8");
const m = html.match(/const SONGS = (\[.*?\]);\n/s);
let songs = null;
try { songs = m ? JSON.parse(m[1]) : null; } catch { songs = null; }
check(!!songs && songs.length === 119, "SONGS has 119 entries (got " + (songs ? songs.length : "unparseable") + ")");
check(!!songs && songs.filter((s) => s.yt).length === 33, "33 songs carry an MV id");

// 4. feature markers
const markers = [
  "<title>Kenshi Yonezu — Complete Songs</title>",
  'id="gachaModal"', 'id="quizModal"', 'id="detailModal"', 'id="cardModal"',
  'id="audio"', 'id="audioB"',           // preview player + DJ deck B
  'id="collection"', 'id="colGrid"',     // collection view
  "spotify-player.js",                   // Web Playback SDK (lazy-loaded)
  "ky-gacha-collection-v1", "ky-gacha-duppoints-v1",
  "ky-volume-v1", "ky-quiz-best-v1", "ky-quiz-unlock-v1",
  'id="quizUnlockFx"', 'id="quizRetry"', "むずかしい解禁",
  "spPlayIntroApp", "/v1/me/player/devices",
  'id="quizOpenApp"', 'id="quizOpenAppPlay"', "spKeepAlive",
  "spPreviewPeak", "ky-quiz-silent-v1",
  "ky-spotify-client-v1", "ky-spotify-tokens-v1", "ky-spotify-tracks-v1",
];
for (const marker of markers) check(html.includes(marker), "marker " + marker);

// 5. storage centralisation: strip block comments, then no direct calls
const script = html.split("<script>")[1].split("</script>")[0]
  .replace(/\/\*[\s\S]*?\*\//g, "");
check(!/[^.]\blocalStorage\s*\./.test(script.replace("() => localStorage", "")),
  "no direct localStorage calls outside storage.js");
check(!/[^.]\bsessionStorage\s*\./.test(script.replace("() => sessionStorage", "")),
  "no direct sessionStorage calls outside storage.js");

console.log(failures ? `\n${failures} check(s) FAILED` : "\nall smoke checks passed");
process.exit(failures ? 1 : 0);
