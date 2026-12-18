/**
 * Detail produktu – část 1: nákupní část podle Figmy (Detail, 17. 12.).
 *   Vpravo od fotky: štítek země, údaje Příprava / Chuť / Zpracování, perex, výběr gramáže s cenou za kg,
 *   cena a Do košíku, tři řádky „Pražíme… / Expedujeme… / Doprava zdarma“.
 * Nákup používá stejný kód jako karta (karta.js → nakupDetailu): ceny z variants.json, v jiné měně nebo ceníku
 * od Shoptetu, po přidání „− počet +“. Nativní formulář Shoptetu (výběr varianty, množství, tlačítko) jen skryjeme.
 * Jen u káv z variants.json; ostatní produkty zůstávají s nativním formulářem.
 * Část 2: lišta s nákupem (Figma „Sticky“: po odscrollování pod hlavní tlačítko – desktop v levém sloupci pod fotkou,
 *   mobil přichycená dole) a galerie s tečkami a šipkami (Detail – galerie / merch).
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

/** Pseudo-karta pro nakupDetailu: kód karty očekává .p-in > .p-in-in, .p-tools a a.name. */
function pseudoKarta(trida) {
  const koren = el("div", trida);
  const pIn = el("div", "p-in");
  pIn.append(el("div", "p-in-in"));
  const odkaz = el("a", "name");
  odkaz.href = location.href;
  odkaz.hidden = true;
  koren.append(pIn, el("div", "p-tools"), odkaz);
  return koren;
}

/** Galerie: tečky + šipky + přejetí prstem. Fotku mění Shoptet (klik na jeho skrytý náhled) → zvětšení i výměna zůstávají jeho. */
function galerie() {
  const obal = document.querySelector(".p-detail .p-image-wrapper");
  const nahledy = [...(obal?.querySelectorAll(".p-thumbnails a.p-thumbnail") ?? [])];
  if (!obal || nahledy.length < 2 || obal.querySelector(".ch-galerie")) return;
  let aktivni = Math.max(0, nahledy.findIndex((a) => a.classList.contains("highlighted")));
  const ovladani = el("div", "ch-galerie");
  const tlacitko = (trida, popis) => {
    const b = el("button", trida);
    b.type = "button";
    b.setAttribute("aria-label", popis);
    return b;
  };
  const zpet = tlacitko("ch-galerie__zpet", "Předchozí fotka");
  const dal = tlacitko("ch-galerie__dal", "Další fotka");
  const tecky = el("div", "ch-galerie__tecky");
  const body = nahledy.map((_, i) => {
    const b = tlacitko("ch-galerie__tecka", `Fotka ${i + 1} z ${nahledy.length}`);
    b.addEventListener("click", () => ukaz(i));
    tecky.append(b);
    return b;
  });
  function ukaz(i, kliknout = true) {
    const novy = (i + nahledy.length) % nahledy.length;
    // klik na náhled = výměna fotky Shoptetem; na už zvolený náhled Shoptet otevře zvětšení → neklikat
    if (kliknout && novy !== aktivni) nahledy[novy].click();
    aktivni = novy;
    body.forEach((b, j) => (j === aktivni ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  }
  zpet.addEventListener("click", () => ukaz(aktivni - 1));
  dal.addEventListener("click", () => ukaz(aktivni + 1));
  ovladani.append(zpet, tecky, dal);
  obal.append(ovladani);
  obal.classList.add("ch-galerie-on");
  ukaz(aktivni, false);
  // přejetí prstem po fotce
  const foto = obal.querySelector(".p-image");
  let x0 = null;
  foto?.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  foto?.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) ukaz(aktivni + (dx < 0 ? 1 : -1));
  }, { passive: true });
}

/** Lišta s nákupem: stejný nákup jako hlavní (vlastní pseudo-karta), gramáž se s hlavní synchronizuje. */
function lista(produkt, hlavni, cenyNesedi) {
  const p = document.querySelector(".p-detail");
  if (!p || p.querySelector(".ch-detail-lista")) return;
  const koren = pseudoKarta("ch-detail-lista");
  koren.setAttribute("aria-label", "Rychlý nákup");
  koren.setAttribute("role", "region");
  const nahled = document.querySelector(".p-thumbnails a.p-thumbnail img, .p-image img");
  if (nahled) {
    const img = el("img", "ch-detail-lista__foto");
    img.src = nahled.getAttribute("data-src") || nahled.src;
    img.alt = "";
    img.width = img.height = 72;
    img.loading = "lazy";
    koren.prepend(img);
  }
  const nazev = (document.querySelector(".p-detail-inner-header h1")?.textContent ?? produkt.nazev).split(" - ")[0].trim();
  koren.prepend(el("p", "ch-detail-lista__nazev", nazev));
  p.append(koren);
  nakupDetailu(koren, produkt, cenyNesedi);

  // synchronizace gramáže oběma směry
  const prenes = (z, na) => z.addEventListener("change", (e) => {
    const cil = na.querySelector(`.ch-gramaz input[value="${e.target.value}"]`);
    if (cil && !cil.checked) {
      cil.checked = true;
      cil.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  prenes(hlavni, koren);
  prenes(koren, hlavni);
  const zvolena = hlavni.querySelector(".ch-gramaz input:checked");
  const cil = zvolena && koren.querySelector(`.ch-gramaz input[value="${zvolena.value}"]`);
  if (cil && !cil.checked) {
    cil.checked = true;
    cil.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // zobrazit, až hlavní tlačítko odjede nahoru z okna
  const tools = hlavni.querySelector(".p-tools");
  if (!tools || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([z]) => {
    document.body.classList.toggle("ch-lista-videt", !z.isIntersecting && z.boundingClientRect.top < 0);
  }).observe(tools);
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
  const koren = pseudoKarta("ch-detail-nakup");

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
  lista(produkt, koren, cenyNesedi);
}

export function initDetail() {
  if (!document.body.classList.contains("type-detail")) return;
  galerie();
  vylepsiDetail();
}
