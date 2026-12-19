/**
 * Výpis kategorie:
 * - Počty podle Figmy: nad kartami „17 položek“, pod kartami „Zobrazeno 14 z 17 položek“.
 * - „Načíst další“ + návrat zpět (poznámka agentury ve Figmě): Shoptet po načtení přepne adresu na /strana-N/,
 *   takže po návratu z detailu by byla vidět jen N-tá stránka. Adresu proto vracíme na výpis bez /strana-N/,
 *   počet načtených stránek a pozici si pamatujeme v sessionStorage a při návratu (Zpět) je obnovíme.
 * - Časté dotazy: spodní popis kategorie (administrace → kategorie → spodní popis). Nadpis (h2–h4) = otázka,
 *   text pod ním = odpověď → rozbalovací <details>. Nadpis „Časté dotazy“ (h2) se použije, jinak se doplní.
 * Shoptet po AJAX filtrování výpis překresluje → znovu na ShoptetDOMPageContentLoaded.
 */
const tvar = (n) => (n === 1 ? "položka" : n >= 2 && n <= 4 ? "položky" : "položek");
const STRANA = /\/strana-(\d+)\/?$/;
const zakladUrl = () => location.pathname.replace(STRANA, "/") + location.search;
const klic = () => `ch-vypis:${zakladUrl()}`;

function upravPocty() {
  const nahore = document.querySelector(".listItemsTotal");
  const dole = document.querySelector(".listingControls .itemsTotal");
  const celkem = celkemPolozek(); // „Položek celkem: 14“ i náš přepis „14 položek“ – první číslo v textu
  if (!Number.isFinite(celkem) || !celkem) return;
  if (nahore && !nahore.dataset.ch) {
    nahore.dataset.ch = "1";
    nahore.textContent = `${celkem} ${tvar(celkem)}`;
  }
  if (dole) {
    const text = `Zobrazeno ${pocetKaret()} z ${celkem} ${celkem === 1 ? "položky" : "položek"}`;
    if (dole.textContent !== text) dole.textContent = text;
  }
}
// okno „Přidáno do košíku“ má vlastní #products (doporučení) → počítat jen výpis
const pocetKaret = () => [...document.querySelectorAll("#products > .product")].filter((p) => !p.closest("#colorbox")).length;
const celkemPolozek = () =>
  Number(document.querySelector(".listItemsTotal")?.textContent.match(/\d[\d\s]*/)?.[0].replace(/\s/g, "")) || 0;

/* Shoptet po „Načíst další“ přepíše spodek výpisu až po své události („14 položek celkem“) → hlídat změny */
function hlidejSpodek() {
  const obal = document.querySelector("#content"); // Shoptet nahrazuje i obal spodku → hlídat výš
  if (!obal || obal.dataset.chHlidam) return;
  obal.dataset.chHlidam = "1";
  new MutationObserver(() => {
    const dole = document.querySelector(".listingControls .itemsTotal");
    if (dole && !dole.textContent.startsWith("Zobrazeno")) upravPocty();
  }).observe(obal, { childList: true, subtree: true });
}

/* ── Načíst další: zapamatovat a po návratu obnovit ── */
function ulozStav(zmena) {
  try {
    const stav = { strany: 1, y: 0, ...JSON.parse(sessionStorage.getItem(klic()) ?? "{}"), ...zmena };
    sessionStorage.setItem(klic(), JSON.stringify(stav));
  } catch {
    /* soukromý režim apod. – bez obnovy */
  }
}
function poNacteniDalsich() {
  const m = location.pathname.match(STRANA);
  if (m) {
    ulozStav({ strany: Number(m[1]) });
    history.replaceState(history.state, "", zakladUrl());
  }
  upravPocty();
}
const cekejNaDalsi = () =>
  new Promise((hotovo) => {
    const t = setTimeout(hotovo, 8000);
    document.addEventListener("ShoptetDOMPageMoreProductsLoaded", () => (clearTimeout(t), hotovo()), { once: true });
  });

async function obnovPoNavratu() {
  let stav = null;
  try {
    stav = JSON.parse(sessionStorage.getItem(klic()) ?? "null");
  } catch {
    return;
  }
  const navigace = performance.getEntriesByType("navigation")[0]?.type;
  if (navigace !== "back_forward") {
    sessionStorage.removeItem(klic()); // nová návštěva výpisu = od začátku
    return;
  }
  if (!stav || STRANA.test(location.pathname)) return;
  history.scrollRestoration = "manual";
  const naStranu = pocetKaret();
  const zaklad = location.pathname;
  for (let i = 1; i < stav.strany; i++) {
    const tlacitko = document.querySelector(".loadMore__button");
    if (!tlacitko) break;
    // Shoptet při takto rychlém načítání po návratu tlačítko sám neaktualizuje → adresu další stránky dáme sami
    tlacitko.dataset.url = `${zaklad}strana-${i + 1}/${location.search}`;
    const nacteno = cekejNaDalsi();
    tlacitko.click();
    await nacteno;
  }
  // tlačítko srovnat s počtem načtených karet
  const zbyva = celkemPolozek() - pocetKaret();
  const loadMore = document.querySelector(".loadMore");
  if (loadMore && zbyva <= 0) loadMore.remove();
  else if (loadMore && naStranu) {
    const tlacitko = loadMore.querySelector(".loadMore__button");
    tlacitko.dataset.url = `${zaklad}strana-${stav.strany + 1}/${location.search}`;
    tlacitko.textContent = `Načíst další ${Math.min(naStranu, zbyva)}`;
  }
  upravPocty();
  if (stav.y) window.scrollTo(0, stav.y);
  history.scrollRestoration = "auto";
}

/**
 * Otázky (nadpisy) a text pod nimi až k další otázce → rozbalovací <details> (.ch-faq__polozka / __otazka / __odpoved).
 * Sdílí FAQ kategorie (spodní popis) a kapitola Časté dotazy v detailu produktu.
 */
export function rozbalovaciOtazky(otazky, prvniOtevrena = false) {
  otazky.forEach((h, i) => {
    const det = document.createElement("details");
    det.className = "ch-faq__polozka";
    if (prvniOtevrena && i === 0) det.open = true;
    const sum = document.createElement("summary");
    sum.className = "ch-faq__otazka";
    sum.innerHTML = h.innerHTML;
    const odp = document.createElement("div");
    odp.className = "ch-faq__odpoved";
    while (h.nextElementSibling && !otazky.includes(h.nextElementSibling)) odp.append(h.nextElementSibling);
    det.append(sum, odp);
    h.replaceWith(det);
  });
}

/* ── Časté dotazy ze spodního popisu ── */
function casteDotazy() {
  const popis = document.querySelector(".category__secondDescription");
  if (!popis || popis.dataset.ch) return;
  const otazky = [...popis.querySelectorAll(":scope > :is(h2, h3, h4)")].filter((h) => !/časté dotazy/i.test(h.textContent));
  if (!otazky.length) return;
  popis.dataset.ch = "1";
  popis.classList.add("ch-faq");
  if (![...popis.querySelectorAll(":scope > h2")].some((h) => /časté dotazy/i.test(h.textContent))) {
    const h2 = document.createElement("h2");
    h2.textContent = "Časté dotazy";
    popis.prepend(h2);
  }
  rozbalovaciOtazky(otazky, true);
}

export function initVypis() {
  if (!document.body.classList.contains("type-category")) return;
  upravPocty();
  casteDotazy();
  hlidejSpodek();
  document.addEventListener("ShoptetDOMPageContentLoaded", () => {
    upravPocty();
    casteDotazy();
    hlidejSpodek();
  });
  document.addEventListener("ShoptetDOMPageMoreProductsLoaded", poNacteniDalsich);
  // pozice při odchodu (odkaz na detail, Zpět) – pagehide spolehlivě i na mobilu
  window.addEventListener("pagehide", () => {
    if (sessionStorage.getItem(klic())) ulozStav({ y: Math.round(window.scrollY) });
  });
  obnovPoNavratu();
}
