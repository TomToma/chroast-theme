/**
 * Stáhne kávy z testovacího shopu 823520 přes API a vytvoří dist/variants.json pro přepínač gramáže na kartě produktu.
 * Soubor je veřejný (jsDelivr) → obsahuje jen data, která jsou vidět i na webu (žádné nákupní ceny ani počty skladem).
 *
 * Klíč = cesta URL produktu (např. "/filtr/lucky-seven-costa-rica-filter-2/"), tu má karta ve výpisu v odkazu.
 * Varianta: priceId (= hodnota, kterou Shoptet posílá do košíku), gramáž, cena, cena/kg, dostupnost.
 *
 * Spuštění: npx tsx scripts/build-variants.ts
 * Na konci vypíše souhrn a nesrovnalosti v datech (pro klienta).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/env.ts";
import { api } from "./lib/shoptet.ts";

// KONFIGURACE
const KATEGORIE_KAVA = "5f5ac7ec-3639-11ea-beb1-002590dad85e"; // VÝBĚROVÁ KÁVA (/kava/)
const PRIPRAVA: Record<string, string> = {
  // URL kategorie → způsob přípravy (chip na kartě)
  "/espresso/": "espresso",
  "/filtr/": "filtr",
  "/do-automatu/": "kancelar",
};
// Země původu zatím není v parametrech → odvozujeme z názvu („NÁZEV - Země Espresso“). Doporučení: filtrovací parametr „Země“.
const ZEME = ["Brazil", "Colombia", "Costa Rica", "Ethiopia", "Guatemala", "Honduras", "Indonesia", "Kenya", "Nicaragua", "Peru", "Rwanda", "Burundi", "El Salvador", "Panama", "Mexico", "Uganda", "Tanzania", "Yemen", "India"];

type Varianta = {
  priceId: number;
  kod: string;
  label: string;
  gramy: number | null;
  cena: number;
  cenaPuvodni: number | null; // když je akční cena
  cenaZaKg: number | null;
  dostupnost: string;
  skladem: boolean;
};
type Kava = {
  guid: string;
  nazev: string;
  url: string;
  priprava: string | null;
  chut: string[];
  zeme: string | null;
  priznaky: string[];
  varianty: Varianta[];
};

const nesrovnalosti: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "250 g" → 250, "250g" → 250, "1 kg" → 1000, "5x1kg" → 5000 */
function gramy(text: string): number | null {
  const m = text.replace(",", ".").match(/(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g)\b/i);
  if (!m) return null;
  const kusy = m[1] ? +m[1] : 1;
  return Math.round(kusy * +m[2] * (m[3].toLowerCase() === "kg" ? 1000 : 1));
}

async function vsechnyProdukty(): Promise<any[]> {
  const out: any[] = [];
  for (let strana = 1; ; strana++) {
    const r = await api("GET", `/api/products?categoryGuid=${KATEGORIE_KAVA}&visibility=visible&itemsPerPage=100&page=${strana}`);
    out.push(...r.data.products);
    if (strana >= (r.data.paginator?.pageCount ?? 1)) return out;
  }
}

function prevedVariantu(v: any, nazev: string): Varianta | null {
  if (!v.visible) return null;
  const priceId = Number(v.url?.match(/variantId=(\d+)/)?.[1]);
  if (!priceId) {
    nesrovnalosti.push(`${nazev}: varianta ${v.code} nemá priceId v URL`);
    return null;
  }
  const label = (v.parameters ?? []).map((p: any) => p.paramValue).join(" / ") || v.name || "";
  const g = gramy(label);
  if (g === null) nesrovnalosti.push(`${nazev}: nelze přečíst gramáž z „${label}“`);
  if (/\d(g|kg)\b/i.test(label)) nesrovnalosti.push(`${nazev}: hodnota „${label}“ bez mezery (sjednotit na „250 g“)`);
  const zakladni = Number(v.price);
  const akcni = v.actionPrice ? Number(v.actionPrice) : null;
  const cena = akcni ?? zakladni;
  return {
    priceId,
    kod: v.code,
    label: label.replace(/(\d)(g|kg)\b/i, "$1 $2"),
    gramy: g,
    cena,
    cenaPuvodni: akcni ? zakladni : null,
    cenaZaKg: g ? Math.round((cena / g) * 1000) : null,
    dostupnost: v.availability?.name ?? "",
    skladem: v.availability?.id === -1 || /skladem/i.test(v.availability?.name ?? ""),
  };
}

const vysledek: Record<string, Kava> = {};
for (const p of await vsechnyProdukty()) {
  const d = (await api("GET", `/api/products/${p.guid}?include=variantParameters,flags,filteringParameters`)).data;
  await sleep(150);
  const url = new URL(d.url).pathname;
  const kategorie = new URL(d.defaultCategory?.url ?? d.url).pathname.replace(/^(\/[^/]+\/).*$/, "$1");
  const chut = (d.filteringParameters ?? [])
    .filter((f: any) => /chu[tť]/i.test(f.displayName ?? f.name ?? ""))
    .flatMap((f: any) => (f.values ?? []).map((v: any) => v.name ?? v.value));
  const priznaky = (d.flags ?? []).map((f: any) => f.title);
  const zeme = ZEME.find((z) => d.name.toLowerCase().includes(z.toLowerCase())) ?? null;

  // kontrola: příznak chuti vs. filtrovací parametr Chuť
  const chutZPriznaku = priznaky.filter((t: string) => /sladk|ovocn|exoti/i.test(t));
  if (chutZPriznaku.length && chut.length && !chutZPriznaku.some((t: string) => chut.includes(t)))
    nesrovnalosti.push(`${d.name}: příznak „${chutZPriznaku.join(", ")}“ ≠ parametr Chuť „${chut.join(", ")}“`);
  if (!chut.length) nesrovnalosti.push(`${d.name}: chybí filtrovací parametr Chuť`);
  if (!zeme && kategorie !== "/do-automatu/") nesrovnalosti.push(`${d.name}: země původu nejde odvodit z názvu`);

  const varianty = (d.variants ?? [])
    .map((v: any) => prevedVariantu(v, d.name))
    .filter(Boolean)
    .sort((a: Varianta, b: Varianta) => (a.gramy ?? 0) - (b.gramy ?? 0)) as Varianta[];

  vysledek[url] = {
    guid: d.guid,
    nazev: d.name,
    url,
    priprava: PRIPRAVA[kategorie] ?? null,
    chut,
    zeme,
    priznaky,
    varianty,
  };
}

const json = { vygenerovano: new Date().toISOString(), zdroj: "823520", produkty: vysledek };
mkdirSync(join(ROOT, "dist"), { recursive: true });
writeFileSync(join(ROOT, "dist", "variants.json"), JSON.stringify(json));

const pocetVariant = Object.values(vysledek).reduce((s, k) => s + k.varianty.length, 0);
console.log(`dist/variants.json: ${Object.keys(vysledek).length} káv, ${pocetVariant} variant, ${(JSON.stringify(json).length / 1024).toFixed(1)} kB`);
if (nesrovnalosti.length) {
  console.log(`\nNesrovnalosti v datech (${nesrovnalosti.length}):`);
  for (const n of nesrovnalosti) console.log(`  - ${n}`);
}
