/**
 * Automatické kontroly testovacího shopu 823520 podle pravidel briefu. Ukončí se kódem 1, když něco neprojde.
 *
 *   npx tsx scripts/check.ts            – kontroluje nasazenou verzi
 *   npx tsx scripts/check.ts --local    – kontroluje lokální dist/ (CSS, JS i variants.json podstrčí prohlížeči) – před deployem
 *
 * Kontroly (390 a 1440 px; HP, výpis, detail, košík, vyhledávání s výsledky i bez):
 *   - žádné JS chyby, CLS < 0,1, stránka neroluje do strany
 *   - právě 1× H1, popupy Shoptetu zavřené
 *   - microdata beze změny: detail 1× Product, ≥1× Offer; výpis BreadcrumbList
 *   - výpis: všechny karty s daty mají přepínač gramáže
 *   - ceny ve variants.json = ceny v microdatech Offer na detailu (brief: ceny v přepínači musí sedět s Offer)
 *   - informativně: LCP (laboratorně, bez throttlingu – jen pro srovnání verzí)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import { ROOT, vyzaduj } from "./lib/env.ts";

const SHOP = "https://823520.myshoptet.com";
const LOKALNE = process.argv.includes("--local");
const CDN_LOCAL = "https://cdn.jsdelivr.net/gh/TomToma/chroast-theme@local/dist/";
const STRANKY = [
  { nazev: "HP", url: "/" },
  { nazev: "výpis", url: "/kava/" },
  { nazev: "detail", url: "/filtr/lucky-seven-costa-rica-filter-2/" },
  { nazev: "košík", url: "/kosik/" },
  { nazev: "vyhledávání", url: "/vyhledavani/?string=filtr" },
  { nazev: "vyhledávání nic", url: "/vyhledavani/?string=krtecek" },
];

const chyby: string[] = [];
const fail = (kde: string, co: string) => chyby.push(`${kde}: ${co}`);

async function pripravKontext(ctx: BrowserContext) {
  if (LOKALNE) {
    const dist = (f: string) => readFileSync(join(ROOT, "dist", f), "utf8");
    // nasazené odkazy (libovolný commit) i lokální podstrčený skript → lokální soubory
    await ctx.route("**/chroast-theme@*/dist/chroast.css", (r) => r.fulfill({ contentType: "text/css", body: dist("chroast.css") }));
    await ctx.route("**/chroast-theme@*/dist/chroast.js", (r) => r.fulfill({ contentType: "text/javascript", body: dist("chroast.js") }));
    await ctx.route("**/chroast-theme@*/dist/variants.json", (r) => r.fulfill({ contentType: "application/json", body: dist("variants.json") }));
    await ctx.route("**/chroast-theme@*/dist/fonts/*", (r) =>
      r.fulfill({ contentType: "font/woff2", body: readFileSync(join(ROOT, "dist", "fonts", new URL(r.request().url()).pathname.split("/").pop()!)) }),
    );
  }
  await ctx.addInitScript(() => {
    const w = window as any;
    w.__cls = 0;
    w.__lcp = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) { w.__cls += e.value; (w.__zdroje ||= []).push(+e.value.toFixed(3) + " " + (e.sources || []).map((s: any) => s.node ? (s.node.id || String(s.node.className || s.node.nodeName)).slice(0, 30) : "?").join(",")); }
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
}

async function prihlas(page: Page) {
  await page.goto(`${SHOP}/ochrana-pristupu/`);
  await page.fill("#projectAccessLogin", vyzaduj("SHOPTET_TEST_USER"));
  await page.fill("#projectAccessPassword", vyzaduj("SHOPTET_TEST_PASSWORD"));
  await Promise.all([page.waitForNavigation(), page.click("#verifyPageForm [type=submit]")]);
}

const MERENI = `(() => {
  scrollTo(9999, 0); const D = document.documentElement;
  // mobil při přetečení neroluje do strany, ale stránku oddálí (innerWidth > šířka displeje) – 8. 12. sr-only v karuselu
  const rolujeDoStrany = scrollX > 0 || D.scrollWidth > D.clientWidth + 1 || innerWidth > D.clientWidth + 1; scrollTo(0, 0);
  const vis = (sel) => [...document.querySelectorAll(sel)].filter(e => { const s = getComputedStyle(e); return s.display !== "none" && s.visibility !== "hidden" && e.offsetHeight > 0; }).length;
  const offers = [...document.querySelectorAll('[itemtype$="schema.org/Offer"]')].map(o => {
    const q = (p) => o.querySelector('[itemprop="' + p + '"]')?.getAttribute("content");
    return { sku: q("sku"), price: Number(q("price")) };
  });
  return {
    zdroje: window.__zdroje || [], cls: window.__cls, lcp: Math.round(window.__lcp), rolujeDoStrany,
    h1: document.querySelectorAll("h1").length,
    popupy: vis(".popup-widget") + vis(".user-action-in > div"),
    product: document.querySelectorAll('[itemtype$="schema.org/Product"]').length,
    breadcrumb: document.querySelectorAll('[itemtype$="schema.org/BreadcrumbList"]').length,
    offers,
    karty: document.querySelectorAll(".products .p[data-micro-identifier]").length,
    vylepsene: document.querySelectorAll("[data-ch-karta]").length,
    jsNacten: [...document.scripts].some(s => s.src.includes("chroast-theme")),
  };
})()`;

const variants = JSON.parse(readFileSync(join(ROOT, "dist", "variants.json"), "utf8"));
const cenyJson = new Map<string, number>();
for (const p of Object.values<any>(variants.produkty)) for (const v of p.varianty) cenyJson.set(v.kod, v.cena);

const browser = await chromium.launch();
try {
  for (const sirka of [390, 1440]) {
    const mobil = sirka < 768;
    const ctx = await browser.newContext({ viewport: { width: sirka, height: 900 }, isMobile: mobil, hasTouch: mobil, locale: "cs-CZ" });
    await pripravKontext(ctx);
    const page = await ctx.newPage();
    const jsChyby: string[] = [];
    page.on("pageerror", (e) => jsChyby.push(e.message));
    await prihlas(page);

    if (LOKALNE) {
      // vložit lokální JS i tam, kde ještě není nasazený
      await ctx.route(/823520\.myshoptet\.com\/(?!action|ochrana).*$/, async (r) => {
        if (r.request().resourceType() !== "document") return r.continue();
        const res = await r.fetch();
        let html = await res.text();
        if (!html.includes("chroast.js")) html = html.replace("</head>", `<script src="${CDN_LOCAL}chroast.js" defer></script></head>`);
        r.fulfill({ response: res, body: html });
      });
    }

    for (const s of STRANKY) {
      const kde = `${s.nazev} ${sirka}px`;
      jsChyby.length = 0;
      await page.goto(SHOP + s.url, { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);
      const m: any = await page.evaluate(MERENI);

      if (jsChyby.length) fail(kde, `JS chyby: ${jsChyby.slice(0, 2).join(" | ")}`);
      if (m.cls >= 0.1) fail(kde, `CLS ${m.cls.toFixed(3)} ≥ 0,1 (${m.zdroje.join(" | ")})`);
      if (m.rolujeDoStrany) fail(kde, "stránka roluje do strany");
      // známá výjimka: prázdný košík má od Shoptetu h1.sr-only + h1 „košík je prázdný“ (HTML nelze měnit, /kosik/ je v robots.txt zakázaný)
      const maxH1 = s.nazev === "košík" ? 2 : 1;
      // známá výjimka: výsledky vyhledávání mají od Shoptetu nadpis jako h2, žádné H1 (stránka je noindex)
      const minH1 = s.nazev.startsWith("vyhledávání") ? 0 : 1;
      if (m.h1 < minH1 || m.h1 > maxH1) fail(kde, `počet H1 = ${m.h1}`);
      if (m.popupy) fail(kde, `otevřené popupy Shoptetu: ${m.popupy}`);
      if (!m.jsNacten) fail(kde, "chroast.js není na stránce");
      if (s.nazev === "výpis") {
        if (!m.breadcrumb) fail(kde, "chybí BreadcrumbList");
        if (m.vylepsene < m.karty) fail(kde, `přepínač jen u ${m.vylepsene}/${m.karty} karet`);
      }
      if (s.nazev === "detail") {
        if (m.product !== 1) fail(kde, `Product microdata = ${m.product}`);
        if (!m.offers.length) fail(kde, "chybí Offer microdata");
        for (const o of m.offers) {
          const j = cenyJson.get(o.sku);
          if (j === undefined) fail(kde, `Offer ${o.sku} není ve variants.json`);
          else if (Math.abs(j - o.price) > 0.5) fail(kde, `cena ${o.sku}: Offer ${o.price} ≠ variants.json ${j}`);
        }
      }
      console.log(
        `  ${kde.padEnd(16)} CLS ${m.cls.toFixed(3)}  LCP ${m.lcp} ms  H1 ${m.h1}` +
          (s.nazev === "výpis" ? `  karty ${m.vylepsene}/${m.karty}` : "") +
          (s.nazev === "detail" ? `  Offer ${m.offers.length}` : "") +
          (m.cls >= 0.01 ? `\n      posuny: ${m.zdroje.join(" | ")}` : ""),
      );
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(`\nKontrola ${LOKALNE ? "lokální verze" : "nasazené verze"}: ${chyby.length ? `${chyby.length} chyb` : "vše v pořádku"}`);
for (const c of chyby) console.log(`  ✗ ${c}`);
process.exit(chyby.length ? 1 : 0);
