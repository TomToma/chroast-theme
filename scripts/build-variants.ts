/**
 * Stáhne produkty z testovacího shopu 823520 přes API a vytvoří dist/variants.json pro kartu produktu ve výpisu:
 *   - káva (kategorie VÝBĚROVÁ KÁVA): gramáže, ceny, chuť, země, fotky,
 *   - merch (varianty s parametrem Barva): barvy s cenou a fotkou varianty, fotky,
 *   (viditelné i dostupné jen přes adresu)
 *   - ostatní viditelné produkty s víc fotkami: jen fotky (dnes nepotřebné – šipky na kartě zrušené 17. 12.; karta jen vypne druhou fotku).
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
// Země původu = filtrovací parametr „Země původu“ (kód zeme-puvodu, založen 1. 12. 2026). Může mít víc hodnot (blendy).
const PARAM_ZEME = "zeme-puvodu";
// Zpracování = filtrovací parametr „Zpracování“ (kód zpracovani, založen 18. 12. 2026: Promyté, Naturální, Honey…).
// Detail podle něj ukáže údaj nahoře a vloží společný text ze stránky /detail-spolecne-texty/.
const PARAM_ZPRACOVANI = "zpracovani";
const PARAM_CHUT = "chut-2";
// Chuťový profil = filtrovací parametr (kód chutovy-profil, 19. 12. 2026; skupiny tónů: Čokoláda, Ořechy, Citrusy…) → detail
const PARAM_PROFIL = "chutovy-profil";
// Barva merche = parametr variant „Barva“ (index barva-2, hodnoty BLACK, SAGE GREEN…)
const PARAM_BARVA = "barva-2";
// Fotky na kartě: velikost „detail“ (423 × 423, stejná jako hlavní fotka karty). Do JSON jde jen podepsaný název souboru,
// cestu (cdn.myshoptet.com/…/detail/) si karta vezme ze své hlavní fotky.
const FOTKA_VELIKOST = "detail";

type Cena = {
  cena: number;
  cenaPuvodni: number | null; // když je akční cena
  cenaZaKg: number | null;
  sDph: boolean;
};
type Varianta = Cena & {
  priceId: number;
  kod: string;
  label: string;
  gramy: number | null;
  dostupnost: string;
  skladem: boolean;
  /** merch: index fotky varianty v poli fotky */
  fotka?: number | null;
};
// Do veřejného JSON jde VÝHRADNĚ hlavní ceník (= ceny, které vidí každý návštěvník).
// Ostatní ceníky (velkoobchod, firmy) jsou důvěrné – karta je pro přihlášené zákazníky
// s jiným ceníkem (dataLayer customer.priceListId ≠ 1) bere ze Shoptetu (HTML), ne odsud.
const HLAVNI_CENIK = 1;
type Kava = {
  typ: "kava" | "merch" | "varianty" | "jine";
  guid: string;
  nazev: string;
  url: string;
  priprava: string | null;
  chut: string[];
  /** chuťové tóny z 1. řádku krátkého popisu („ŠVESTKY | MELASA | SUŠENKY“ → ["švestky", "melasa", "sušenky"]) */
  tony: string[];
  /** země původu z parametru: kód hodnoty (= třída štítku) a název */
  zeme: { kod: string; nazev: string }[];
  /** zpracování z parametru (název hodnoty), u káv bez parametru null */
  zpracovani?: string | null;
  chutovyProfil?: string[];
  priznaky: string[];
  varianty: Varianta[];
  /** podepsané názvy souborů fotek v pořadí z administrace (1. = hlavní) */
  fotky: string[];
};

const nesrovnalosti: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "250 g" → 250, "250g" → 250, "1 kg" → 1000, "1 000 g" → 1000, "5x1kg" → 5000 */
function gramy(text: string): number | null {
  const m = text.replace(/(\d)[\s\u00a0]+(?=\d{3}\b)/g, "$1").replace(",", ".").match(/(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g)\b/i);
  if (!m) return null;
  const kusy = m[1] ? +m[1] : 1;
  return Math.round(kusy * +m[2] * (m[3].toLowerCase() === "kg" ? 1000 : 1));
}

async function vsechnyProdukty(kategorie?: string): Promise<any[]> {
  const out: any[] = [];
  const filtr = kategorie ? `categoryGuid=${kategorie}&` : "";
  // i „jen přes adresu“ (detail-only): detail je veřejný, potřebuje gramáže, chuťový profil a přípravu stejně jako viditelné kávy
  for (const viditelnost of ["visible", "detail-only"]) {
    for (let strana = 1; ; strana++) {
      const r = await api("GET", `/api/products?${filtr}visibility=${viditelnost}&itemsPerPage=100&page=${strana}`);
      out.push(...r.data.products);
      if (strana >= (r.data.paginator?.pageCount ?? 1)) break;
    }
  }
  return out;
}

/** Hlavní ceník: kód varianty → položka ceníku. */
async function nactiHlavniCenik(): Promise<Map<string, any>> {
  const polozky = new Map<string, any>();
  for (let strana = 1; ; strana++) {
    const r = await api("GET", `/api/pricelists/${HLAVNI_CENIK}?itemsPerPage=1000&page=${strana}`);
    for (const p of r.data.pricelist ?? []) polozky.set(p.code, p);
    if (strana >= (r.data.paginator?.pageCount ?? 1)) return polozky;
    await sleep(150);
  }
}

function cenaZCeniku(p: any, gramy: number | null): Cena {
  const zakladni = Number(p.price.price);
  const akcni = p.price.actionPrice ? Number(p.price.actionPrice) : null;
  const cena = akcni ?? zakladni;
  return {
    cena,
    cenaPuvodni: akcni ? zakladni : null,
    cenaZaKg: gramy ? Math.round((cena / gramy) * 1000) : null,
    sDph: p.includingVat !== false,
  };
}

function prevedVariantu(v: any, nazev: string, merch: boolean, fotky: any[]): Varianta | null {
  if (!v.visible) return null;
  const priceId = Number(v.url?.match(/variantId=(\d+)/)?.[1]);
  if (!priceId) {
    nesrovnalosti.push(`${nazev}: varianta ${v.code} nemá priceId v URL`);
    return null;
  }
  const label = (v.parameters ?? []).map((p: any) => p.paramValue).join(" / ") || v.name || "";
  // gramáž: z měrné jednotky Shoptetu (Množství v balení, vyplněno 18. 12. 2026), jinak z názvu varianty
  const mu = v.measureUnit;
  const zJednotky = mu && Number(mu.packagingAmount) > 0 && /^(g|kg)$/.test(mu.packagingUnitName ?? "")
    ? Math.round(Number(mu.packagingAmount) * (mu.packagingUnitName === "kg" ? 1000 : 1))
    : null;
  const g = merch ? null : zJednotky ?? gramy(label);
  if (!merch && g === null) nesrovnalosti.push(`${nazev}: nelze přečíst gramáž z „${label}“`);
  if (!merch && g !== null && zJednotky === null) nesrovnalosti.push(`${nazev}: ${v.code} nemá vyplněné Množství v balení (gramáž z názvu)`);
  if (!merch && zJednotky !== null && gramy(label) !== null && gramy(label) !== zJednotky)
    nesrovnalosti.push(`${nazev}: ${v.code} název „${label}“ ≠ Množství v balení ${mu.packagingAmount} ${mu.packagingUnitName}`);
  if (!merch && /\d(g|kg)\b/i.test(label)) nesrovnalosti.push(`${nazev}: hodnota „${label}“ bez mezery (sjednotit na „250 g“)`);
  // hlavní ceník; když varianta v ceníku chybí, vezme se cena z produktu
  const hlavni = hlavniCenik.get(v.code);
  const zaklad = hlavni
    ? cenaZCeniku(hlavni, g)
    : cenaZCeniku({ price: { price: v.price, actionPrice: v.actionPrice }, includingVat: v.includingVat }, g);
  if (!hlavni) nesrovnalosti.push(`${nazev}: varianta ${v.code} chybí v hlavním ceníku`);
  else if (Number(hlavni.price.price) !== Number(v.price))
    nesrovnalosti.push(`${nazev}: ${v.code} cena produktu ${v.price} ≠ hlavní ceník ${hlavni.price.price}`);

  if (zaklad.cena === 0) {
    nesrovnalosti.push(`${nazev}: ${v.code} má v hlavním ceníku cenu 0 – vynecháno`);
    return null;
  }

  return {
    priceId,
    kod: v.code,
    label: label.replace(/(\d)(g|kg)\b/i, "$1 $2"),
    gramy: g,
    ...zaklad,
    dostupnost: v.availability?.name ?? "",
    skladem: v.availability?.id === -1 || /skladem/i.test(v.availability?.name ?? ""),
    ...(merch ? { fotka: v.image ? (i => (i < 0 ? null : i))(fotky.findIndex((f: any) => f.name === v.image)) : null } : {}),
  };
}

const hlavniCenik = await nactiHlavniCenik();

const kavy = new Set((await vsechnyProdukty(KATEGORIE_KAVA)).map((p) => p.guid));
const vysledek: Record<string, Kava> = {};
for (const p of await vsechnyProdukty()) {
  const d = (await api("GET", `/api/products/${p.guid}?include=variantParameters,flags,filteringParameters,images,measureUnit`)).data;
  await sleep(150);
  if (!d.url) continue;
  const url = new URL(d.url).pathname;
  const obrazky = [...(d.images ?? [])].sort((a: any, b: any) => (a.priority ?? 0) - (b.priority ?? 0));
  const fotky = obrazky
    .map((i: any) => i.signedCdnNames?.find((c: any) => c.type === FOTKA_VELIKOST)?.name)
    .filter(Boolean) as string[];
  const priznaky = (d.flags ?? []).map((f: any) => f.title);
  const zaklad = { guid: d.guid, nazev: d.name, url, priznaky, fotky };
  const prazdne = { priprava: null, chut: [], tony: [], zeme: [] };

  if (!kavy.has(d.guid)) {
    const merch = (d.variants ?? []).some((v: any) => (v.parameters ?? []).some((x: any) => x.paramIndex === PARAM_BARVA));
    if (merch) {
      const poradi = (v: any) => v.parameters?.find((x: any) => x.paramIndex === PARAM_BARVA)?.valuePriority ?? 0;
      const varianty = [...d.variants]
        .sort((a: any, b: any) => poradi(a) - poradi(b))
        .map((v: any) => prevedVariantu(v, d.name, true, obrazky))
        .filter(Boolean) as Varianta[];
      for (const v of varianty) if (v.fotka == null) nesrovnalosti.push(`${d.name}: varianta ${v.kod} (${v.label}) nemá fotku`);
      const barvy = varianty.map((v) => v.label);
      if (new Set(barvy).size < barvy.length) nesrovnalosti.push(`${d.name}: barva je u víc variant („${barvy.join(", ")}“)`);
      vysledek[url] = { typ: "merch", ...zaklad, ...prazdne, varianty };
    } else if ((d.variants ?? []).filter((v: any) => v.visible).length > 1) {
      // jiné produkty s variantami (dárkový poukaz – hodnoty 500 Kč, 1 000 Kč…): na detailu volba jako u gramáže
      const varianty = d.variants.map((v: any) => prevedVariantu(v, d.name, true, obrazky)).filter(Boolean) as Varianta[];
      // virtuální produkty (poukaz) nemají v API dostupnost – Shoptet je prodává normálně („Skladem“)
      for (const v of varianty) if (!v.dostupnost) v.skladem = true;
      vysledek[url] = { typ: "varianty", ...zaklad, ...prazdne, varianty };
    } else if (fotky.length > 1) {
      vysledek[url] = { typ: "jine", ...zaklad, ...prazdne, varianty: [] };
    }
    continue;
  }

  const kategorie = new URL(d.defaultCategory?.url ?? d.url).pathname.replace(/^(\/[^/]+\/).*$/, "$1");
  const chut = (d.filteringParameters ?? [])
    // pevně podle kódu (chut-2 = Chuť: Sladké/Ovocné/Exotické) – podle názvu by sem spadl i „Chuťový profil“ (19. 12.)
    .filter((f: any) => f.code === PARAM_CHUT)
    .flatMap((f: any) => (f.values ?? []).map((v: any) => v.name ?? v.value));
  // Chuťové tóny nejsou samostatný údaj – Chroast je píše jako 1. řádek krátkého popisu, oddělené „|“.
  // Křehké (závisí na psaní textu) → doporučit klientovi parametr „Chuťové tóny“.
  const prvniRadek =
    (d.shortDescription ?? "")
      .replace(/&nbsp;/g, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .split("\n")
      .map((x: string) => x.trim())
      .find(Boolean) ?? "";
  const tony = prvniRadek.includes("|")
    ? prvniRadek.split("|").map((x: string) => x.trim().toLocaleLowerCase("cs")).filter(Boolean)
    : [];
  if (!tony.length) nesrovnalosti.push(`${d.name}: krátký popis nezačíná chuťovými tóny („A | B | C“)`);
  const zeme = (d.filteringParameters ?? [])
    .filter((f: any) => f.code === PARAM_ZEME)
    .flatMap((f: any) => (f.values ?? []).map((v: any) => ({ kod: v.valueIndex, nazev: v.name })));

  // víc hodnot (směsi: Promyté + Naturální, 19. 12. 2026) → „Promyté a naturální“
  const zpracovani =
    ((d.filteringParameters ?? []).find((f: any) => f.code === PARAM_ZPRACOVANI)?.values ?? [])
      .map((v: any, i: number) => (i ? v.name.toLowerCase() : v.name))
      .join(" a ") || null;

  // kontrola: příznak chuti vs. filtrovací parametr Chuť
  const chutZPriznaku = priznaky.filter((t: string) => /sladk|ovocn|exoti/i.test(t));
  if (chutZPriznaku.length && chut.length && !chutZPriznaku.some((t: string) => chut.includes(t)))
    nesrovnalosti.push(`${d.name}: příznak „${chutZPriznaku.join(", ")}“ ≠ parametr Chuť „${chut.join(", ")}“`);
  if (!chut.length) nesrovnalosti.push(`${d.name}: chybí filtrovací parametr Chuť`);
  if (!zeme.length) nesrovnalosti.push(`${d.name}: chybí parametr Země původu`);

  const varianty = (d.variants ?? [])
    .map((v: any) => prevedVariantu(v, d.name, false, obrazky))
    .filter(Boolean)
    .sort((a: Varianta, b: Varianta) => (a.gramy ?? 0) - (b.gramy ?? 0)) as Varianta[];

  vysledek[url] = {
    typ: "kava",
    ...zaklad,
    priprava: PRIPRAVA[kategorie] ?? null,
    chut,
    tony,
    zeme,
    zpracovani,
    chutovyProfil: ((d.filteringParameters ?? []).find((f: any) => f.code === PARAM_PROFIL)?.values ?? []).map((v: any) => v.name),
    varianty,
  };
}

const json = { vygenerovano: new Date().toISOString(), zdroj: "823520", produkty: vysledek };
mkdirSync(join(ROOT, "dist"), { recursive: true });
writeFileSync(join(ROOT, "dist", "variants.json"), JSON.stringify(json));

const pocetVariant = Object.values(vysledek).reduce((s, k) => s + k.varianty.length, 0);
const pocet = (t: string) => Object.values(vysledek).filter((k) => k.typ === t).length;
console.log(`dist/variants.json: ${pocet("kava")} káv, ${pocet("merch")} merch, ${pocet("jine")} jen fotky, ${pocetVariant} variant, ${(JSON.stringify(json).length / 1024).toFixed(1)} kB`);
if (nesrovnalosti.length) {
  console.log(`\nNesrovnalosti v datech (${nesrovnalosti.length}):`);
  for (const n of nesrovnalosti) console.log(`  - ${n}`);
}
