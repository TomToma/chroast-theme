/**
 * Screenshoty klíčových stránek testovacího shopu 823520 (HP, /kava/, detail, košík) na 390 a 1440 px.
 * Přihlásí se přes ochranu přístupu (SHOPTET_TEST_USER, SHOPTET_TEST_PASSWORD), do košíku vloží 1. kávu z výpisu.
 *
 * Spuštění: npx tsx scripts/screenshots.ts [nazev-sady]   (výchozí: baseline-RRRR-MM-DD)
 * Výstup:   docs/internal/screenshots/<nazev-sady>/
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { ROOT, vyzaduj } from "./lib/env.ts";

const SHOP = "https://823520.myshoptet.com";
const SIRKY = [390, 1440];
const sada = process.argv[2] ?? `baseline-${new Date().toISOString().slice(0, 10)}`;
const VYSTUP = join(ROOT, "docs", "internal", "screenshots", sada);

async function prihlas(page: Page) {
  await page.goto(`${SHOP}/ochrana-pristupu/`);
  await page.fill("#projectAccessLogin", vyzaduj("SHOPTET_TEST_USER"));
  await page.fill("#projectAccessPassword", vyzaduj("SHOPTET_TEST_PASSWORD"));
  await Promise.all([page.waitForNavigation(), page.click("#verifyPageForm [type=submit]")]);
  if (page.url().includes("ochrana-pristupu")) throw new Error("Přihlášení do testovacího shopu selhalo");
}

async function fotka(page: Page, url: string, nazev: string, sirka: number) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(VYSTUP, `${nazev}-${sirka}.png`), fullPage: true });
  console.log(`  ${nazev}-${sirka}.png`);
}

mkdirSync(VYSTUP, { recursive: true });
const browser = await chromium.launch();
try {
  for (const sirka of SIRKY) {
    const mobil = sirka < 768;
    const ctx = await browser.newContext({
      viewport: { width: sirka, height: mobil ? 844 : 900 },
      deviceScaleFactor: mobil ? 2 : 1,
      isMobile: mobil,
      hasTouch: mobil,
      locale: "cs-CZ",
    });
    const page = await ctx.newPage();
    await prihlas(page);

    await fotka(page, `${SHOP}/`, "hp", sirka);
    await fotka(page, `${SHOP}/kava/`, "kava", sirka);

    const detail = await page.locator(".product a.name, .products .p a.name").first().getAttribute("href");
    if (!detail) throw new Error("Ve výpisu /kava/ nenalezen žádný produkt");
    await fotka(page, new URL(detail, SHOP).href, "detail", sirka);

    // vložit do košíku (stačí jednou za kontext) a vyfotit košík
    // varianta (gramáž) se vybírá v <select>, bez ní Shoptet do košíku nevloží
    for (const select of await page.locator("#product-detail-form select").all()) {
      const hodnota = await select.locator("option:not([value=''])").first().getAttribute("value");
      if (hodnota) await select.selectOption(hodnota);
    }
    await page.waitForTimeout(500);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/action/Cart/"), { timeout: 15000 }).catch(() => null),
      page.locator("#product-detail-form .add-to-cart-button").first().click(),
    ]);
    await page.waitForTimeout(1500);
    await fotka(page, `${SHOP}/kosik/`, "kosik", sirka);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`Hotovo: ${VYSTUP}`);
