/**
 * Detail produktu – část 1: nákupní část podle Figmy (Detail, 17. 12.).
 *   Vpravo od fotky: štítek země, údaje Příprava / Chuť / Zpracování, perex, výběr gramáže s cenou za kg,
 *   cena a Do košíku, tři řádky „Pražíme… / Expedujeme… / Doprava zdarma“.
 * Nákup používá stejný kód jako karta (karta.js → nakupDetailu): ceny z variants.json, v jiné měně nebo ceníku
 * od Shoptetu, po přidání „− počet +“. Nativní formulář Shoptetu (výběr varianty, množství, tlačítko) jen skryjeme.
 * Jen u káv z variants.json; ostatní produkty zůstávají s nativním formulářem.
 */
import { nactiData, nakupDetailu, popisChuti } from "./karta.js";

const PRIPRAVA = { espresso: "Espresso", filtr: "Filtr", kancelar: "Do automatu" };
const CHUT = { "Sladké": "Sladká", "Ovocné": "Ovocná", "Exotické": "Exotická" };
// společné pro všechny kávy (Figma: USP pod tlačítkem) – texty od klienta, měnit tady
const USP = [
  ["zrnko", "Pražíme v úterý a ve čtvrtek"],
  ["balik", "Expedujeme následující pracovní den"],
  ["doprava", "Od 750 Kč doprava zdarma"],
];

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
};

/** Perex z krátkého popisu (prozatímní – dnes je v něm i řádek tónů, údaje „Název: hodnota“ a text o pražení).
 *  Bere první blok, který není řádek tónů („A | B | C“) ani údaj „Něco: hodnota“. Builder pak krátký popis zjednoduší. */
function perex(kratky) {
  if (!kratky) return "";
  for (const b of kratky.querySelectorAll("p, h1, h2, h3, h4, h5, h6, div")) {
    if (b.querySelector("p, h1, h2, h3, h4, h5, h6, div")) continue;
    const t = b.textContent.replace(/\s+/g, " ").trim();
    if (!t || t.includes("|") || /^[^:]{2,30}:/.test(t) || /upražíme|expedujeme/i.test(t)) continue;
    // perex psaný VERZÁLKAMI → věta
    return t === t.toLocaleUpperCase("cs") ? t.charAt(0) + t.slice(1).toLocaleLowerCase("cs") : t;
  }
  return "";
}

function udaje(produkt) {
  const dl = el("dl", "ch-detail-udaje");
  const radek = (nazev, hodnota) => {
    if (!hodnota) return;
    const r = el("div", "");
    r.append(el("dt", "", nazev), el("dd", "", hodnota));
    dl.append(r);
  };
  radek("Příprava", PRIPRAVA[produkt.priprava]);
  const chut = produkt.chut?.map((c) => CHUT[c] ?? c).join(", ");
  const tony = (produkt.tony ?? []).join(", ");
  radek("Chuť", chut && tony ? `${chut} – ${tony}` : chut || tony || popisChuti(produkt));
  radek("Zpracování", produkt.zpracovani);
  return dl.childElementCount ? dl : null;
}

function usp() {
  const ul = el("ul", "ch-detail-usp");
  for (const [ikona, text] of USP) {
    const li = el("li", `ch-detail-usp__${ikona}`, text);
    ul.append(li);
  }
  return ul;
}

/** Ceny variant, jak je Shoptet vypsal do stránky (pro tohoto zákazníka, v jeho měně): priceId → { cislo, text }. */
function cenyZeStranky() {
  const out = new Map();
  const html = document.documentElement.innerHTML;
  for (const m of html.matchAll(/"id":(\d+),"code":"(?:[^"\\]|\\.)*","price":"((?:[^"\\]|\\.)+)"[^{}]*?"priceUnformatted":([\d.]+)/g)) {
    let text = m[2];
    try {
      text = JSON.parse(`"${m[2]}"`);
    } catch {
      /* necháme */
    }
    out.set(Number(m[1]), { cislo: Number(m[3]), text: text.replace(/\s+/g, " ").trim() });
  }
  return out;
}

async function vylepsiDetail() {
  const info = document.querySelector(".p-detail .p-info-wrapper");
  if (!info || info.dataset.chDetail) return;
  const data = await nactiData();
  const produkt = data?.get(location.pathname);
  if (!produkt || produkt.typ !== "kava" || !produkt.varianty.length) return;
  info.dataset.chDetail = "1";
  document.body.classList.add("ch-detail");

  // horní část: země, údaje, perex (název H1 přesune CSS do pravého sloupce)
  const hlava = el("div", "ch-detail-hlava");
  const zeme = produkt.zeme?.[0];
  if (zeme) hlava.append(el("span", `ch-zeme ch-zeme--${zeme.kod}`, zeme.nazev));
  const dl = udaje(produkt);
  if (dl) hlava.append(dl);
  const text = perex(info.querySelector(".p-short-description"));
  if (text) hlava.append(el("p", "ch-detail-perex", text));

  // nákup: pseudo-karta pro nakupDetailu (struktura, kterou kód karty očekává)
  const koren = el("div", "ch-detail-nakup");
  const pIn = el("div", "p-in");
  pIn.append(el("div", "p-in-in"));
  const tools = el("div", "p-tools");
  const odkaz = el("a", "name");
  odkaz.href = location.href;
  odkaz.hidden = true;
  koren.append(pIn, tools, odkaz);

  info.prepend(hlava, koren, usp());
  // pojistka jako u karet: ceny z mikrodat stránky (vypsal Shoptet teď) musí sedět s variants.json
  const cenyNaStrance = new Map();
  for (const o of document.querySelectorAll('.p-detail [itemprop="offers"]')) {
    const kod = o.querySelector('[itemprop="sku"]')?.getAttribute("content");
    const cena = Number(o.querySelector('[itemprop="price"]')?.getAttribute("content"));
    if (kod && cena) cenyNaStrance.set(kod, cena);
  }
  const cenyNesedi = produkt.varianty.some((v) => cenyNaStrance.has(v.kod) && Math.abs(cenyNaStrance.get(v.kod) - v.cena) > 0.5);
  const { rezimShoptet } = nakupDetailu(koren, produkt, cenyNesedi);

  // cena za kg pod každou gramáží (Figma). Gramáž je v Shoptetu (Množství v balení) → variants.json.
  // Hlavní ceník v Kč: z variants.json; jiná měna / ceník: z ceny varianty, kterou Shoptet vypsal do stránky.
  const ceny = rezimShoptet ? cenyZeStranky() : null;
  const cislo = (n, des) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: des, maximumFractionDigits: des }).format(n);
  for (const input of koren.querySelectorAll(".ch-gramaz input")) {
    const v = produkt.varianty.find((x) => String(x.priceId) === input.value);
    if (!v?.gramy) continue;
    let text = "";
    if (!rezimShoptet && v.cenaZaKg) text = `${cislo(v.cenaZaKg, 0)} Kč/kg`;
    else if (ceny?.has(v.priceId)) {
      const { cislo: c, text: t } = ceny.get(v.priceId);
      const des = /,\d{2}\b/.test(t) ? 2 : 0; // „€12,70“ → 2 desetinná místa, „310 Kč“ → 0
      text = `${t.replace(/\d[\d\s\u00a0.,]*\d|\d/, cislo((c * 1000) / v.gramy, des))}/kg`;
    }
    if (text) input.parentElement.append(el("small", "ch-gramaz__kg", text));
  }
}

export function initDetail() {
  if (!document.body.classList.contains("type-detail")) return;
  vylepsiDetail();
}
