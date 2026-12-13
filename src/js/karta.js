/**
 * Karta produktu ve výpisu: přepínač gramáže (radio) + tlačítko „cena | Do košíku“.
 *
 * - Párování: div.p[data-micro-identifier] = guid produktu ve variants.json.
 * - Bez JS / bez dat zůstává původní karta Shoptetu (odkazy gramáží vedou na detail) – progressive enhancement.
 * - Ceny: veřejný variants.json obsahuje jen hlavní ceník. Zákazník s jiným ceníkem (dataLayer customer.priceListId ≠ 1)
 *   nebo karta, kde cena „od“ od Shoptetu nesedí s JSON → ceny se načtou z detailu produktu (Shoptet je spočítá pro zákazníka).
 * - Vložení do košíku: shoptet.cartShared.addToCart({ priceId, amount }) – stejná cesta jako tlačítko na detailu (měření zůstává).
 * - Stav „v košíku“ (Figma 12. 12.): je-li zvolená gramáž v košíku, místo „Do košíku“ je „− počet +“.
 *   Obsah košíku = dataLayer[0].shoptet.cart (priceId, quantity, itemId), změny ohlásí událost ShoptetCartUpdated.
 *   Změna počtu: updateQuantityInCart({ itemId, priceId, amount }), odebrání: removeFromCart({ itemId, priceId }).
 * - Text karty: štítek země, příprava, „Ovocná chuť – švestky, melasa, sušenky“ (tóny z variants.json).
 * - Merch (typ „merch“): místo gramáže výběr barvy (select, Figma Card – merch), změna barvy ukáže fotku varianty.
 * - Fotky: má-li produkt víc fotek, karta dostane šipky (+ posun prstem). PROZATÍMNÍ – BEZ NÁVRHU (šipky v návrhu nejsou).
 *   Nahrazuje Shoptet „swap-images“ (druhá fotka při najetí), které by se s šipkami a přiblížením z návrhu pralo.
 */

const HLAVNI_CENIK = 1;
const PRIPRAVA = { espresso: "Espresso", filtr: "Filtr", kancelar: "Do automatu" };
const CHUT = { "Sladké": "Sladká chuť", "Ovocné": "Ovocná chuť", "Exotické": "Exotická chuť" };
const PREFEROVANA_GRAMAZ = 250; // předvolba; nejbližší dostupná varianta (Figma: „Nejoblíbenější“ – upřesnit)

const kc = new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", maximumFractionDigits: 0 });
const cenaText = (n) => kc.format(n).replace(/ Kč$/, " Kč");

function priceListId() {
  try {
    return window.dataLayer?.[0]?.shoptet?.customer?.priceListId ?? HLAVNI_CENIK;
  } catch {
    return HLAVNI_CENIK;
  }
}

/** „Sladká chuť – švestky, melasa“ (karta, košík) */
export function popisChuti(produkt) {
  const chut = produkt.chut?.map((c) => CHUT[c] ?? c).join(", ") ?? "";
  const tony = (produkt.tony ?? []).join(", ");
  return chut && tony ? `${chut} – ${tony}` : chut || tony.charAt(0).toLocaleUpperCase("cs") + tony.slice(1);
}

let dataPromise = null;
let dataAdresa = null;
/** Data produktů (variants.json) – stejný slib pro všechny moduly; bez adresy použije tu z initKarty. */
export function nactiData(url = dataAdresa) {
  if (!url) return Promise.resolve(null);
  dataPromise ??= fetch(url, { credentials: "omit" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      if (!json) return null;
      const podleGuid = new Map();
      for (const p of Object.values(json.produkty)) podleGuid.set(p.guid, p);
      return podleGuid;
    })
    .catch(() => null);
  return dataPromise;
}

/** Ceny variant pro přihlášeného zákazníka z HTML detailu: priceId → text ceny („1 155 Kč“). */
const cenyZDetailu = new Map();
function nactiCenyZDetailu(url) {
  if (!cenyZDetailu.has(url)) {
    cenyZDetailu.set(
      url,
      fetch(url, { credentials: "same-origin" })
        .then((r) => r.text())
        .then((html) => {
          const out = new Map();
          // Shoptet vypisuje varianty jako {"16-16":{"name":…,"id":2029,"code":"1018\/200","price":"390 Kč",…}}
          for (const m of html.matchAll(/"id":(\d+),"code":"[^"]*","price":"([^"]+)"/g)) out.set(Number(m[1]), m[2]);
          return out;
        })
        .catch(() => new Map()),
    );
  }
  return cenyZDetailu.get(url);
}

/** Obsah košíku: priceId → { quantity, itemId } */
function kosik() {
  const mapa = new Map();
  try {
    for (const i of window.dataLayer?.[0]?.shoptet?.cart ?? []) mapa.set(Number(i.priceId), { quantity: Number(i.quantity), itemId: i.itemId });
  } catch {
    /* bez dat = prázdný košík */
  }
  return mapa;
}
const prekreslitKarty = new Set();
let pocitadloKaret = 0;

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
};

function vychoziVarianta(varianty) {
  const dostupne = varianty.filter((v) => v.skladem);
  const zdroj = dostupne.length ? dostupne : varianty;
  return zdroj.reduce((nej, v) =>
    Math.abs((v.gramy ?? 0) - PREFEROVANA_GRAMAZ) < Math.abs((nej.gramy ?? 0) - PREFEROVANA_GRAMAZ) ? v : nej,
  );
}

/** Šipky mezi fotkami produktu. Vrací funkci ukaz(index), nebo null (jedna fotka). */
function galerie(karta, produkt) {
  const fotky = produkt.fotky ?? [];
  const odkaz = karta.querySelector("a.image");
  const img = odkaz?.querySelector("img");
  const src = img?.getAttribute("src") ?? "";
  if (!img || fotky.length < 2 || !/\/detail\//.test(src)) return null;
  const zaklad = src.replace(/[^/]*$/, ""); // …/user/shop/detail/
  // vypnout Shoptet swap-images (druhá fotka při najetí myší)
  karta.classList.remove("swap-images");
  img.classList.remove("swap-image");
  img.removeAttribute("data-next");

  let aktualni = 0;
  const nacteno = new Set([0]);
  const prednacti = (i) => {
    if (nacteno.has(i)) return;
    nacteno.add(i);
    new Image().src = zaklad + fotky[i];
  };
  const ukaz = (n) => {
    if (n == null || n < 0) return;
    aktualni = (n + fotky.length) % fotky.length;
    img.removeAttribute("srcset");
    img.src = zaklad + fotky[aktualni];
    prednacti((aktualni + 1) % fotky.length);
  };

  const sipky = el("div", "ch-foto");
  const tlacitko = (smer, popis) => {
    const b = el("button", `ch-foto__sipka ch-foto__sipka--${smer}`);
    b.type = "button";
    b.setAttribute("aria-label", `${popis} fotka – ${produkt.nazev}`);
    b.addEventListener("click", () => ukaz(aktualni + (smer === "dalsi" ? 1 : -1)));
    return b;
  };
  sipky.append(tlacitko("predchozi", "Předchozí"), tlacitko("dalsi", "Další"));
  odkaz.after(sipky);
  // první najetí / dotyk → přednačíst další fotku, ať je přepnutí okamžité
  karta.addEventListener("pointerenter", () => prednacti(1), { once: true });

  // posun prstem po fotce
  let start = null;
  odkaz.addEventListener("touchstart", (e) => (start = e.touches[0].clientX), { passive: true });
  odkaz.addEventListener("touchend", (e) => {
    if (start == null) return;
    const dx = e.changedTouches[0].clientX - start;
    start = null;
    if (Math.abs(dx) > 40) ukaz(aktualni + (dx < 0 ? 1 : -1));
  });
  return ukaz;
}

function vylepsiKartu(karta, produkt, rezimShoptet) {
  if (karta.dataset.chKarta) return;
  karta.dataset.chKarta = "1";
  const ukazFotku = galerie(karta, produkt);
  const varianty = produkt.varianty;
  if (!varianty.length) return;
  const merch = produkt.typ === "merch";

  const guid = produkt.guid;
  const cisloKarty = ++pocitadloKaret;
  // merch: předvolit barvu, jejíž fotka je hlavní fotkou karty (ať výběr sedí s obrázkem)
  const vychozi = (merch && varianty.find((v) => v.skladem && v.fotka === 0)) || vychoziVarianta(varianty);
  const wrapper = karta.querySelector(".widget-parameter-wrapper") ?? karta.querySelector(".p-in");
  const tools = karta.querySelector(".p-tools");
  if (!wrapper || !tools) return;

  karta.classList.add("ch-karta");

  // štítek země na obrázku (absolutně → bez posunu layoutu); blend = více zemí → první
  const zeme = produkt.zeme?.[0];
  const obrazek = karta.querySelector("a.image");
  if (zeme && obrazek) obrazek.append(el("span", `ch-zeme ch-zeme--${zeme.kod}`, zeme.nazev));

  // příprava + chuť s tóny (místo rezervuje CSS: .p-in-in má min-height)
  const meta = el("div", "ch-meta");
  if (PRIPRAVA[produkt.priprava]) meta.append(el("span", "ch-priprava", PRIPRAVA[produkt.priprava]));
  const textChuti = popisChuti(produkt);
  if (textChuti) meta.append(el("p", "ch-chut", textChuti));
  karta.querySelector(".p-in-in")?.append(meta);

  // přepínač gramáže (káva) / výběr barvy (merch)
  const fs = el("fieldset", "ch-gramaz");
  fs.append(el("legend", "sr-only", `Velikost balení – ${produkt.nazev}`));
  for (const v of varianty) {
    const label = el("label", "ch-gramaz__volba");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `ch-gramaz-${guid}-${cisloKarty}`; // jedinečné i pro stejnou kávu na stránce dvakrát (výpis + karusel)
    input.value = String(v.priceId);
    input.checked = v === vychozi;
    input.disabled = !v.skladem;
    label.append(input, el("span", "", v.label));
    fs.append(label);
  }
  const cenaKg = el("p", "ch-cena-kg");
  let barva = null;
  if (merch) {
    const obal = el("label", "ch-barva");
    obal.append(el("span", "sr-only", `Barva – ${produkt.nazev}`));
    barva = el("select", "");
    for (const v of varianty) {
      const o = el("option", "", v.skladem ? v.label : `${v.label} – ${v.dostupnost || "nedostupné"}`);
      o.value = String(v.priceId);
      o.selected = v === vychozi;
      barva.append(o);
    }
    obal.append(barva);
    fs.replaceChildren(obal); // fieldset zůstává jen jako obal (stejné místo v kartě)
    fs.className = "ch-volba-barvy";
  }

  // nákup: [cena | Do košíku] nebo [cena | − počet +]
  const nakup = el("div", "ch-nakup");
  const cena = el("span", "ch-nakup__cena");
  const btn = el("button", "ch-do-kosiku");
  btn.type = "button";
  const btnText = el("span", "ch-do-kosiku__text", "Do košíku");
  const ikona = el("span", "ch-do-kosiku__ikona");
  ikona.setAttribute("aria-hidden", "true");
  btn.append(ikona, btnText);
  const pocet = el("div", "ch-pocet");
  pocet.hidden = true;
  const minus = el("button", "ch-pocet__minus");
  minus.type = "button";
  const plus = el("button", "ch-pocet__plus");
  plus.type = "button";
  plus.setAttribute("aria-label", "Přidat 1 ks");
  const vystup = el("output", "");
  vystup.setAttribute("aria-live", "polite");
  pocet.append(minus, vystup, plus);
  nakup.append(cena, btn, pocet);

  wrapper.classList.add("ch-enhanced");
  wrapper.append(...(merch ? [fs] : [fs, cenaKg]));
  tools.classList.add("ch-enhanced");
  tools.append(nakup);

  let cenyShoptet = null; // Map priceId → text (režim Shoptet)
  const zvolena = () =>
    varianty.find((v) => String(v.priceId) === (merch ? barva.value : fs.querySelector("input:checked")?.value));

  function nastavCenu(v) {
    cena.replaceChildren();
    nakup.querySelector(".ch-nakup__sleva")?.remove();
    if (rezimShoptet) {
      const t = cenyShoptet?.get(v.priceId);
      if (t) cena.append(el("span", "", t));
      return;
    }
    if (v.cenaPuvodni && v.cenaPuvodni > v.cena) {
      const sleva = Math.round((1 - v.cena / v.cenaPuvodni) * 100);
      const stitek = el("span", "ch-nakup__sleva", `−${sleva} %`);
      nakup.prepend(stitek);
      const puvodni = el("s", "ch-nakup__puvodni", cenaText(v.cenaPuvodni));
      puvodni.setAttribute("aria-label", `Původní cena ${cenaText(v.cenaPuvodni)}`);
      cena.append(puvodni);
    }
    cena.append(el("span", "", cenaText(v.cena)));
  }

  function prekresli() {
    const v = zvolena();
    nakup.removeAttribute("aria-busy");
    if (!v) {
      btn.disabled = true;
      cena.replaceChildren();
      btnText.textContent = "Nejdříve si vyberte balíček";
      cenaKg.textContent = "";
      btn.hidden = false;
      pocet.hidden = true;
      return;
    }
    nastavCenu(v);
    cenaKg.textContent = !rezimShoptet && v.cenaZaKg ? `${cenaText(v.cenaZaKg)}/kg` : "";
    const vKosiku = kosik().get(v.priceId);
    if (vKosiku && v.skladem) {
      btn.hidden = true;
      pocet.hidden = false;
      vystup.textContent = String(vKosiku.quantity);
      vystup.setAttribute("aria-label", `V košíku ${vKosiku.quantity} ks`);
      minus.setAttribute("aria-label", vKosiku.quantity > 1 ? "Odebrat 1 ks" : "Odebrat z košíku");
      return;
    }
    btn.hidden = false;
    pocet.hidden = true;
    btn.disabled = !v.skladem;
    btnText.textContent = v.skladem ? "Do košíku" : v.dostupnost || "Nedostupné";
  }

  const shoptet = () => window.shoptet?.cartShared;
  function zaneprazdneno() {
    nakup.setAttribute("aria-busy", "true");
    setTimeout(() => nakup.removeAttribute("aria-busy"), 6000); // pojistka, kdyby Shoptet událost neposlal
  }

  fs.addEventListener("change", () => {
    prekresli();
    if (merch) ukazFotku?.(zvolena()?.fotka);
  });
  btn.addEventListener("click", () => {
    const v = zvolena();
    if (!v || !shoptet()?.addToCart) {
      window.location.href = karta.querySelector("a.name")?.href ?? window.location.href; // záloha: detail
      return;
    }
    zaneprazdneno();
    shoptet().addToCart({ priceId: v.priceId, amount: 1 });
  });
  const zmenPocet = (o) => {
    const v = zvolena();
    const polozka = v && kosik().get(v.priceId);
    if (!polozka || nakup.getAttribute("aria-busy") === "true" || !shoptet()) return;
    zaneprazdneno();
    const novy = polozka.quantity + o;
    if (novy < 1) shoptet().removeFromCart({ itemId: polozka.itemId, priceId: v.priceId });
    else shoptet().updateQuantityInCart({ itemId: polozka.itemId, priceId: v.priceId, amount: novy });
  };
  minus.addEventListener("click", () => zmenPocet(-1));
  plus.addEventListener("click", () => zmenPocet(1));

  if (rezimShoptet) {
    const url = karta.querySelector("a.name")?.href;
    if (url)
      nactiCenyZDetailu(url).then((mapa) => {
        cenyShoptet = mapa;
        prekresli();
      });
  }
  const priZmeneKosiku = () => (karta.isConnected ? prekresli() : prekreslitKarty.delete(priZmeneKosiku)); // po AJAX překreslení karta zmizí
  prekreslitKarty.add(priZmeneKosiku);
  prekresli();
}

/**
 * Karta bez variant (příslušenství, filtry…): Shoptet tam má vlastní formulář „Do košíku“ (form.pr-action s priceId).
 * Nahradíme ho stejným tlačítkem jako u kávy: [cena | Do košíku] → po přidání [cena | − počet +].
 * Cenu bereme z karty (vypsal ji Shoptet pro tohoto zákazníka, takže sedí i pro jiné ceníky).
 */
function jednoduchaKarta(karta) {
  if (karta.dataset.chJednoducha) return;
  const tools = karta.querySelector(".p-tools");
  const form = tools?.querySelector("form.pr-action");
  const priceId = Number(form?.querySelector("input[name=priceId]")?.value);
  const cenaText = karta.querySelector(".price-final strong")?.textContent.replace(/\s+/g, " ").trim();
  if (!priceId || !cenaText) return; // bez tlačítka (např. poukaz jen s „Detail“) nechat Shoptetu
  karta.dataset.chJednoducha = "1";
  karta.classList.add("ch-karta", "ch-karta--jednoducha");
  const nazev = karta.querySelector("a.name")?.textContent.trim() ?? "";

  const nakup = el("div", "ch-nakup");
  const cena = el("span", "ch-nakup__cena");
  cena.append(el("span", "", cenaText));
  const btn = el("button", "ch-do-kosiku");
  btn.type = "button";
  btn.setAttribute("aria-label", `Do košíku – ${nazev}`);
  const ikona = el("span", "ch-do-kosiku__ikona");
  ikona.setAttribute("aria-hidden", "true");
  btn.append(ikona, el("span", "ch-do-kosiku__text", "Do košíku"));
  const pocet = el("div", "ch-pocet");
  pocet.hidden = true;
  const minus = el("button", "ch-pocet__minus");
  minus.type = "button";
  const plus = el("button", "ch-pocet__plus");
  plus.type = "button";
  plus.setAttribute("aria-label", "Přidat 1 ks");
  const vystup = el("output", "");
  vystup.setAttribute("aria-live", "polite");
  pocet.append(minus, vystup, plus);
  nakup.append(cena, btn, pocet);
  tools.classList.add("ch-enhanced");
  tools.append(nakup);

  const shoptet = () => window.shoptet?.cartShared;
  const zaneprazdneno = () => {
    nakup.setAttribute("aria-busy", "true");
    setTimeout(() => nakup.removeAttribute("aria-busy"), 6000);
  };
  function prekresli() {
    nakup.removeAttribute("aria-busy");
    const vKosiku = kosik().get(priceId);
    btn.hidden = !!vKosiku;
    pocet.hidden = !vKosiku;
    if (vKosiku) {
      vystup.textContent = String(vKosiku.quantity);
      vystup.setAttribute("aria-label", `V košíku ${vKosiku.quantity} ks`);
      minus.setAttribute("aria-label", vKosiku.quantity > 1 ? "Odebrat 1 ks" : "Odebrat z košíku");
    }
  }
  btn.addEventListener("click", () => {
    if (!shoptet()?.addToCart) return form.requestSubmit(); // záloha: formulář Shoptetu
    zaneprazdneno();
    shoptet().addToCart({ priceId, amount: 1 });
  });
  const zmenPocet = (o) => {
    const polozka = kosik().get(priceId);
    if (!polozka || nakup.getAttribute("aria-busy") === "true" || !shoptet()) return;
    zaneprazdneno();
    const novy = polozka.quantity + o;
    if (novy < 1) shoptet().removeFromCart({ itemId: polozka.itemId, priceId });
    else shoptet().updateQuantityInCart({ itemId: polozka.itemId, priceId, amount: novy });
  };
  minus.addEventListener("click", () => zmenPocet(-1));
  plus.addEventListener("click", () => zmenPocet(1));
  const priZmeneKosiku = () => (karta.isConnected ? prekresli() : prekreslitKarty.delete(priZmeneKosiku));
  prekreslitKarty.add(priZmeneKosiku);
  prekresli();
}

/** Spáruje karty na stránce s daty. Volá se po načtení i po AJAX překreslení výpisu (filtry, stránkování). */
async function vylepsiVypis(dataUrl) {
  const karty = document.querySelectorAll(".products .p[data-micro-identifier]:not([data-ch-karta])");
  if (!karty.length) return;
  const data = await nactiData(dataUrl);
  if (!data) return;
  const cenik = priceListId();
  for (const karta of karty) {
    const produkt = data.get(karta.dataset.microIdentifier);
    if (!produkt) {
      jednoduchaKarta(karta);
      continue;
    }
    // pojistka: cena „od“ vyrenderovaná Shoptetem pro tohoto zákazníka musí sedět s nejnižší cenou v JSON
    const odShoptet = Number(karta.querySelector("[data-micro-price]")?.dataset.microPrice);
    if (!produkt.varianty.length) {
      vylepsiKartu(karta, produkt, false); // jen fotky
      jednoduchaKarta(karta);
      continue;
    }
    const odJson = Math.min(...produkt.varianty.map((v) => v.cena));
    const rezimShoptet = cenik !== HLAVNI_CENIK || (odShoptet > 0 && Math.abs(odShoptet - odJson) > 0.5);
    vylepsiKartu(karta, produkt, rezimShoptet);
  }
}

/** Vylepšit karty přidané do stránky později (např. doporučení v košíku). */
export const vylepsiNoveKarty = () => (dataAdresa ? vylepsiVypis(dataAdresa) : Promise.resolve());

export function initKarty(dataUrl) {
  dataAdresa = dataUrl;
  const spust = () => vylepsiVypis(dataUrl);
  spust();
  // Shoptet po AJAX změně obsahu (filtrování, stránkování, „načíst další“) vyvolá tuto událost
  document.addEventListener("ShoptetDOMPageContentLoaded", spust);
  document.addEventListener("ShoptetDOMContentLoaded", spust);
  // změna košíku (z karty, z náhledu košíku, z jiné karty se stejnou gramáží) → přepnout tlačítko / počet
  document.addEventListener("ShoptetCartUpdated", () => {
    for (const f of prekreslitKarty) f();
  });
}
