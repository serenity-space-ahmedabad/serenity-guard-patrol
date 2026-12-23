// Build the website for GitHub Pages: web/ → dist/
//  * JavaScript and CSS minified (same code, smaller download; nothing is renamed that pages call by name)
//  * every local script / style link in the pages gets ?v=<release> so phones can keep the files and
//    fetch them again only after a new release (the service worker serves those from its cache)
// Usage: node tools/web/build.mjs <release-id>
import { transform } from "esbuild";
import { cpSync, readFileSync, writeFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { join, extname } from "node:path";
const SRC = "web", OUT = "dist", REL = (process.argv[2] || Date.now().toString(36)).slice(0, 12).replace(/[^\w-]/g, "");
rmSync(OUT, { recursive: true, force: true }); cpSync(SRC, OUT, { recursive: true });
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let before = 0, after = 0;
for (const f of walk(OUT)) {
  const ext = extname(f);
  if ((ext === ".js" && !/\.min\.js$/.test(f)) || ext === ".css") {
    const src = readFileSync(f, "utf8"); before += src.length;
    // a classic script: top-level names stay as they are (pages call them from onclick="…")
    const r = await transform(src, { loader: ext === ".css" ? "css" : "js", minify: true, legalComments: "inline", charset: "utf8", target: ext === ".css" ? undefined : "es2020" });
    writeFileSync(f, r.code); after += r.code.length;
  }
}
for (const f of walk(OUT).filter((x) => x.endsWith(".html"))) {
  const s = readFileSync(f, "utf8").replace(/(<script[^>]+src="|<link[^>]+href=")((?!https?:|\/\/|data:)[^"?#]+\.(?:js|css))(")/g, `$1$2?v=${REL}$3`);
  writeFileSync(f, s);
}
const sw = join(OUT, "sw.js"); writeFileSync(sw, readFileSync(sw, "utf8").replace(/__RELEASE__/g, REL));
console.log(`release ${REL}: js/css ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB`);
