/**
 * Vyřízne ikony a ilustrace z exportu rámce Komponenty (Figma → Export SVG) podle jejich pozice.
 * Šetří volání Figma API: stačí jeden ruční export celého rámce.
 *
 * Postup: SVG se vykreslí v prohlížeči 1:1, pro každý prvek se změří bounding box a do ikony se vezmou
 * prvky ležící v zadané oblasti (+ definice, na které odkazují: clipPath, mask, filter, gradient).
 * UI ikony (prefix „ikona-“) dostanou currentColor místo černé → barví se z CSS.
 *
 * Spuštění: npx tsx scripts/extract-icons.ts [cesta-k-Komponenty.svg]
 * Výstup:   assets/ikony/*.svg, assets/ilustrace/*.svg, dist/ikony.svg (sprite UI ikon)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { ROOT } from "./lib/env.ts";

const ZDROJ = process.argv[2] ?? join(ROOT, "docs", "internal", "figma", "Komponenty.svg");

// [název, x, y, šířka, výška] v souřadnicích rámce Komponenty (1585 × 6767)
const OBLASTI: [string, number, number, number, number][] = [
  ["logo", 95, 125, 415, 100],
  ["ikona-hledat", 98, 315, 38, 40],
  ["ikona-ucet", 174, 315, 36, 40],
  ["ikona-menu", 250, 318, 32, 34],
  ["ikona-zavrit", 325, 318, 32, 34],
  ["ikona-domu", 395, 320, 26, 30],
  ["ikona-mail", 455, 320, 32, 30],
  ["ikona-chevron-mala", 524, 323, 16, 24],
  ["ikona-telefon", 580, 316, 34, 38],
  ["ikona-plus", 648, 318, 32, 34],
  ["ikona-minus", 716, 318, 32, 34],
  ["ikona-kosik", 118, 426, 38, 40],
  ["ikona-facebook", 456, 446, 44, 44],
  ["ikona-instagram", 504, 446, 44, 44],
  ["ikona-sipka-vpravo", 118, 540, 28, 30],
  ["ikona-sipka-vlevo", 118, 585, 28, 30],
  ["ikona-sipka-dolu", 114, 630, 36, 28],
  ["ikona-sipka-nahoru", 114, 673, 36, 28],
  ["usp-zrnko", 650, 446, 48, 48],
  ["usp-balik", 650, 500, 46, 48],
  ["usp-balik-linka", 708, 503, 40, 42],
  ["usp-doprava", 650, 556, 48, 44],
  ["usp-doprava-linka", 712, 558, 42, 38],
  ["usp-kvalita", 655, 606, 38, 48],
  ["usp-kvalita-linka", 712, 606, 42, 52],
  ["ilu-kavovar", 155, 4638, 382, 206],
  ["ilu-moka", 603, 4636, 112, 112],
  ["ilu-salek", 606, 4803, 114, 84],
  ["ilu-mlynek", 606, 4926, 74, 109],
  ["ilu-zrnko", 526, 4900, 52, 48],
  ["ilu-brouk", 450, 4960, 60, 86],
  ["ilu-hrnek", 528, 4430, 80, 66],
  ["ilu-paka", 763, 4648, 104, 89],
  ["ilu-filtr", 776, 4773, 76, 94],
  ["ilu-automat", 778, 4906, 76, 96],
  ["ilu-kavarna", 760, 5058, 108, 84],
  ["ilu-predplatne", 770, 5170, 94, 89],
];

const svg = readFileSync(ZDROJ, "utf8");
const [, sirka, vyska] = svg.match(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/)!;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +sirka, height: 900 } });
await page.setContent(`<!doctype html><body style="margin:0">${svg}</body>`, { timeout: 120000 });

const vysledky = (await page.evaluate(
  `((oblasti) => {
    const root = document.querySelector("svg");
    const deti = [...root.children].filter(e => e.tagName !== "defs");
    const boxy = deti.map(e => { try { const b = e.getBBox(); return { e, b }; } catch { return null; } }).filter(Boolean);
    const defs = root.querySelector("defs");
    const out = {};
    for (const [nazev, x, y, w, h] of oblasti) {
      const tol = 2;
      const vybrane = boxy.filter(({ b }) => (b.width > 0 || b.height > 0) &&
        b.x >= x - tol && b.y >= y - tol && b.x + b.width <= x + w + tol && b.y + b.height <= y + h + tol);
      let telo = vybrane.map(({ e }) => e.outerHTML).join("\\n");
      // přibalit definice, na které prvky odkazují (i rekurzivně)
      const ids = new Set(); let nove = true; let defsHtml = "";
      while (nove) {
        nove = false;
        for (const m of (telo + defsHtml).matchAll(/url\\(#([^)]+)\\)|href="#([^"]+)"/g)) {
          const id = m[1] || m[2];
          if (ids.has(id) || !defs) continue;
          const d = defs.querySelector("#" + CSS.escape(id));
          if (d) { ids.add(id); defsHtml += d.outerHTML + "\\n"; nove = true; }
        }
      }
      // těsný ořez podle skutečného obsahu
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const { b } of vybrane) { x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height); }
      out[nazev] = { pocet: vybrane.length, viewBox: [x1, y1, x2 - x1, y2 - y1].map(v => +v.toFixed(2)), telo, defs: defsHtml };
    }
    return out;
  })(${JSON.stringify(OBLASTI)})`,
)) as Record<string, { pocet: number; viewBox: number[]; telo: string; defs: string }>;
await browser.close();

mkdirSync(join(ROOT, "assets", "ikony"), { recursive: true });
mkdirSync(join(ROOT, "assets", "ilustrace"), { recursive: true });
const symboly: string[] = [];
for (const [nazev, v] of Object.entries(vysledky)) {
  if (!v.pocet) {
    console.log(`  ✗ ${nazev}: v oblasti nic není – upravit souřadnice`);
    continue;
  }
  const ui = nazev.startsWith("ikona-");
  let telo = v.telo;
  // UI ikony jednobarevné → currentColor (barva z CSS); bílá a none zůstávají
  if (ui || nazev === "logo") telo = telo.replace(/(fill|stroke)="(?!none|white|#fff(?:fff)?")(#[0-9A-Fa-f]{3,6}|black)"/g, '$1="currentColor"');
  // plátno: ikony čtvercové s okrajem (nezařízne tloušťku čáry, jednotná velikost), ilustrace těsně + 1 px
  const [x, y, w, h] = v.viewBox;
  const okraj = nazev.startsWith("ilu-") || nazev === "logo" ? 1 : 2;
  const strana = Math.max(w, h) + 2 * okraj;
  const box = nazev.startsWith("ilu-") || nazev === "logo"
    ? [x - okraj, y - okraj, w + 2 * okraj, h + 2 * okraj]
    : [x + w / 2 - strana / 2, y + h / 2 - strana / 2, strana, strana];
  const vb = box.map((n) => +n.toFixed(2)).join(" ");
  // xlink:href (masky čar z Figmy) potřebuje deklaraci jmenného prostoru, jinak SVG jako obrázek nejde načíst
  const xlink = /xlink:/.test(telo + (v.defs ?? "")) ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : "";
  const obsah = `<svg xmlns="http://www.w3.org/2000/svg"${xlink} viewBox="${vb}" fill="none">${v.defs ? `<defs>${v.defs}</defs>` : ""}${telo}</svg>\n`;
  const slozka = nazev.startsWith("ilu-") ? "ilustrace" : "ikony";
  writeFileSync(join(ROOT, "assets", slozka, `${nazev}.svg`), obsah);
  if (ui && !v.defs) symboly.push(`<symbol id="${nazev}" viewBox="${vb}">${telo}</symbol>`);
  console.log(`  ${nazev.padEnd(22)} ${String(v.pocet).padStart(3)} prvků  ${(obsah.length / 1024).toFixed(1)} kB  ${v.viewBox.map(Math.round).join("×")}`);
}
writeFileSync(join(ROOT, "dist", "ikony.svg"), `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${symboly.join("")}</svg>\n`);

// UI ikony jako CSS proměnné (data URI) pro mask-image → barva z currentColor, žádné další požadavky na síť
const promenne = Object.entries(vysledky)
  .filter(([nazev, v]) => nazev.startsWith("ikona-") && v.pocet && !v.defs)
  .map(([nazev]) => {
    const soubor = readFileSync(join(ROOT, "assets", "ikony", `${nazev}.svg`), "utf8").trim().replace(/currentColor/g, "#000");
    return `    --${nazev}: url("data:image/svg+xml,${encodeURIComponent(soubor).replace(/'/g, "%27")}");`;
  });
// barevné ikony jako background-image – detail produktu: USP (pražíme / expedujeme / doprava) a cupping skóre
// (cupping.svg je nakreslená ručně podle Figmy Detail 17. 12. – ve zdroji Komponenty není, proto není v OBLASTI)
for (const nazev of ["usp-zrnko", "usp-balik", "usp-doprava", "cupping"]) {
  const soubor = readFileSync(join(ROOT, "assets", "ikony", `${nazev}.svg`), "utf8").trim();
  promenne.push(`    --${nazev}: url("data:image/svg+xml,${encodeURIComponent(soubor).replace(/'/g, "%27")}");`);
}
writeFileSync(
  join(ROOT, "src", "css", "base", "ikony-data.css"),
  `/* GENEROVÁNO scripts/extract-icons.ts – ručně neupravovat. UI ikony z Figmy jako data URI pro mask-image. */\n@layer tokens {\n  :root {\n${promenne.join("\n")}\n  }\n}\n`,
);
console.log(`src/css/base/ikony-data.css: ${promenne.length} ikon`);
console.log(`dist/ikony.svg: ${symboly.length} symbolů`);
