/**
 * Sestaví src/css/main.css (včetně @import) do dist/chroast.css: spojení, minifikace, prefixy pro cílové prohlížeče.
 * Verzování řeší URL na jsDelivr (hash commitu), proto název souboru zůstává stejný.
 *
 * Spuštění: npx tsx scripts/build.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { browserslistToTargets, bundle } from "lightningcss";
import { ROOT } from "./lib/env.ts";

// Cílové prohlížeče: posledních ~3 let (Safari na iOS je u e-shopů klíčový). Upřesníme podle GA4, pokud data dostaneme.
const targets = browserslistToTargets(["safari >= 15.4", "ios_saf >= 15.4", "chrome >= 111", "firefox >= 113", "edge >= 111", "samsung >= 22"]);

const { code, warnings } = bundle({
  filename: join(ROOT, "src", "css", "main.css"),
  minify: true,
  sourceMap: false,
  targets,
});
for (const w of warnings) console.warn(`Varování: ${w.message} (${w.loc.filename}:${w.loc.line})`);

mkdirSync(join(ROOT, "dist"), { recursive: true });
const soubor = join(ROOT, "dist", "chroast.css");
writeFileSync(soubor, code);
console.log(`dist/chroast.css: ${(code.length / 1024).toFixed(1)} kB, gzip ${(gzipSync(code).length / 1024).toFixed(1)} kB`);

// JS: jeden soubor (IIFE), cíl stejné prohlížeče jako CSS
const js = await build({
  entryPoints: [join(ROOT, "src", "js", "main.js")],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari15.4", "chrome111", "firefox113"],
  write: false,
  legalComments: "none",
  loader: { ".svg": "text" },
});
const jsKod = js.outputFiles[0].text;
writeFileSync(join(ROOT, "dist", "chroast.js"), jsKod);
console.log(`dist/chroast.js: ${(jsKod.length / 1024).toFixed(1)} kB, gzip ${(gzipSync(jsKod).length / 1024).toFixed(1)} kB`);
