/**
 * Mapa HTML Shoptetu na testovacím shopu 823520: pro každý typ stránky uloží HTML a kostru DOM
 * (prvky s id/třídami do zvolené hloubky, opakované sourozence sloučí). Slouží jako podklad pro CSS.
 *
 * Spuštění: npx tsx scripts/dom-map.ts
 * Výstup:   docs/internal/dom/<stranka>.html a docs/internal/dom/<stranka>.outline.txt
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { ROOT, vyzaduj } from "./lib/env.ts";

const SHOP = "https://823520.myshoptet.com";
const VYSTUP = join(ROOT, "docs", "internal", "dom");

// kostra DOM: běží v prohlížeči (jako text, aby ho bundler nepřepisoval)
const KOSTRA = `(() => {
  const MAX_HLOUBKA = 14;
  const VYNECHAT = new Set(["SCRIPT","STYLE","NOSCRIPT","SVG","PATH","LINK","META","BR","TEMPLATE"]);
  const popis = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const tridy = [...el.classList].filter(c => !/^(slick-|kl-|needsclick)/.test(c));
    if (tridy.length) s += "." + tridy.join(".");
    for (const a of ["itemprop","itemtype","role","data-testid","name","type"]) {
      const v = el.getAttribute(a);
      if (v) s += "[" + a + "=" + (a === "itemtype" ? v.replace(/.*\\//, "") : v) + "]";
    }
    return s;
  };
  const radky = [];
  const projdi = (el, hloubka) => {
    if (hloubka > MAX_HLOUBKA || VYNECHAT.has(el.tagName)) return;
    const deti = [...el.children].filter(d => !VYNECHAT.has(d.tagName));
    // sloučit opakované sourozence se stejným popisem (např. 20 karet produktu)
    let i = 0;
    radky.push("  ".repeat(hloubka) + popis(el));
    while (i < deti.length) {
      const p = popis(deti[i]).replace(/#[\\w-]+/, "#…");
      let j = i + 1;
      while (j < deti.length && popis(deti[j]).replace(/#[\\w-]+/, "#…") === p) j++;
      projdi(deti[i], hloubka + 1);
      if (j - i > 1) radky.push("  ".repeat(hloubka + 1) + "… (" + (j - i) + "× " + p + ")");
      i = j;
    }
  };
  projdi(document.body, 0);
  return { body: document.body.className, radky };
})()`;

async function prihlas(page: Page) {
  await page.goto(`${SHOP}/ochrana-pristupu/`);
  await page.fill("#projectAccessLogin", vyzaduj("SHOPTET_TEST_USER"));
  await page.fill("#projectAccessPassword", vyzaduj("SHOPTET_TEST_PASSWORD"));
  await Promise.all([page.waitForNavigation(), page.click("#verifyPageForm [type=submit]")]);
}

async function uloz(page: Page, nazev: string, url: string) {
  const res = await page.goto(url, { waitUntil: "networkidle" }).catch(() => null);
  await page.waitForTimeout(800);
  const { body, radky } = (await page.evaluate(KOSTRA)) as { body: string; radky: string[] };
  writeFileSync(join(VYSTUP, `${nazev}.html`), await page.content());
  writeFileSync(join(VYSTUP, `${nazev}.outline.txt`), `URL: ${page.url()}\nHTTP: ${res?.status()}\nbody: ${body}\n\n${radky.join("\n")}\n`);
  console.log(`  ${nazev.padEnd(14)} ${res?.status()} ${radky.length} řádků  ${page.url().replace(SHOP, "")}`);
}

mkdirSync(VYSTUP, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "cs-CZ" });
const page = await ctx.newPage();
await prihlas(page);

await uloz(page, "homepage", `${SHOP}/`);
await uloz(page, "kategorie", `${SHOP}/kava/`);
const detail = await page.locator(".products .p a.name").first().getAttribute("href");
await uloz(page, "detail", new URL(detail!, SHOP).href);

// do košíku (varianta + tlačítko), pak košík a kroky objednávky
for (const select of await page.locator("#product-detail-form select").all()) {
  const v = await select.locator("option:not([value=''])").first().getAttribute("value");
  if (v) await select.selectOption(v);
}
await Promise.all([
  page.waitForResponse((r) => r.url().includes("/action/Cart/"), { timeout: 15000 }).catch(() => null),
  page.locator("#product-detail-form .add-to-cart-button").first().evaluate((el: HTMLElement) => el.click()),
]);
await page.waitForTimeout(1500);
await uloz(page, "kosik", `${SHOP}/kosik/`);
await uloz(page, "objednavka-1", `${SHOP}/objednavka/krok-1/`);
await uloz(page, "objednavka-2", `${SHOP}/objednavka/krok-2/`);

await uloz(page, "login", `${SHOP}/login/`);
await uloz(page, "registrace", `${SHOP}/registrace/`);
await uloz(page, "zapomenute", `${SHOP}/klient/zapomenute-heslo/`);
await uloz(page, "vyhledavani", `${SHOP}/vyhledavani/?string=kafe`);
await uloz(page, "blog", `${SHOP}/blog/`);
const clanek = await page.locator("#content a[href*='/blog/']").nth(1).getAttribute("href").catch(() => null);
if (clanek) await uloz(page, "clanek", new URL(clanek, SHOP).href);
await uloz(page, "kontakty", `${SHOP}/kontakty/`);
await uloz(page, "404", `${SHOP}/tahle-stranka-neexistuje-404/`);

await browser.close();
console.log(`Hotovo: ${VYSTUP}`);
