// Build script: assemble the single-file index.html from src/.
// Usage: node build.mjs
// Sources are the source of truth; index.html is a generated artifact.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8").replace(/\n$/, "");

// CSS files, concatenated in this order into the <style> block.
const CSS_FILES = [
  "src/css/base.css",
  "src/css/player.css",
  "src/css/views.css",
  "src/css/effects.css",
  "src/css/gacha.css",
  "src/css/quiz.css",
  "src/css/collection.css",
];
// JS files, concatenated in this order after the data block.
const JS_FILES = [
  "src/js/storage.js",
  "src/js/core.js",
  "src/js/views.js",
  "src/js/player.js",
  "src/js/dj.js",
  "src/js/ui.js",
  "src/js/gacha.js",
  "src/js/quiz.js",
  "src/js/main.js",
];

let out = read("src/template.html");
out = out.replace("/*__CSS__*/", () => CSS_FILES.map(read).join("\n"));
out = out.replace("/*__DATA__*/", () => read("src/data/songs.js"));
out = out.replace("/*__MAIN__*/", () => JS_FILES.map(read).join("\n"));
writeFileSync(join(root, "index.html"), out + "\n");
console.log("built index.html", Buffer.byteLength(out + "\n"), "bytes");
