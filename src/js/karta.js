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
 * - Fotky: ve výpisu jen hlavní fotka (agentura 14. 12.: další fotky se ve výpisu nezobrazují, při najetí jen podtržení
 *   názvu a přiblížení fotky) → Shoptet „swap-images“ (druhá fotka při najetí) vypnutý u všech karet. Merch: změna barvy
 *   ukáže fotku varianty. Šipky mezi fotkami (prozatímní od 13. 12.) zrušené 17. 12.
 */

const HLAVNI_CENIK = 1;
const PRIPRAVA = { espresso: "Espresso", filtr: "Filtr", kancelar: "Do automatu" };
const CHUT = { "Sladké": "Sladká chuť", "Ovocné": "Ovocná chuť", "Exotické": "Exotická chuť" };
const PREFEROVANA_GRAMAZ = 250; // předvolba; nejbližší dostupná varianta (Figma: „Nejoblíbenější“ – upřesnit)

/** Měna, ve které zákazník nakupuje. Ceny ve variants.json jsou v Kč → v jiné měně ceny bere karta od Shoptetu. */
export const jeKc = () => (window.dataLayer?.[0]?.shoptet?.currency ?? "CZK") === "CZK";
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
      for (const [url, p] of Object.entries(json.produkty)) {
        podleGuid.set(p.guid, p);
        podleGuid.set(url, p); // detail hledá podle cesty URL („/espresso/apple-pie-…/“) – klíče se s GUID nepletou
      }
      return podleGuid;
    })
    .catch(() => null);
  return dataPromise;
}

/** Číslo z textu ceny („1 155 Kč“ → 1155, „€12,70“ → 12.7); 0, když tam žádné není. */
function cisloCeny(text) {
  const m = String(text ?? "").match(/\d(?:[\d\s\u00a0.]*\d)?(?:,\d+)?/);
  return m ? Number(m[0].replace(/[\s\u00a0.]/g, "").replace(",", ".")) : 0;
}

/** Cena v textu × koeficient, zapsaná jako Shoptet (199,50 Kč, 189 Kč; v měně s haléři vždy 2 místa). */
export function nasobCenu(text, koef, desetiny = null) {
  const m = String(text ?? "").match(/\d(?:[\d\s\u00a0.]*\d)?(?:,\d+)?/);
  if (!m) return text;
  const c = Math.round(cisloCeny(m[0]) * koef * 100) / 100;
  const des = desetiny ?? (/,\d{2}\b/.test(text) || !Number.isInteger(c) ? 2 : 0);
  return text.replace(m[0], new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: des, maximumFractionDigits: des }).format(c));
}

/** Množstevní slevy Shoptetu na detailu (skrytá .quantity-discounts): [{ od, pomer }] vzestupně; [] když nejsou. */
export function urovneSlev() {
  return [...document.querySelectorAll(".p-detail .quantity-discounts .js-quantity-discounts__item")]
    .map((e) => ({ od: Number(e.dataset.amount), pomer: Number(e.dataset.priceRatio) }))
    .filter((u) => u.od > 0 && u.pomer > 0)
    .sort((a, b) => a.od - b.od);
}

/**
 * Ceny variant pro přihlášeného zákazníka z HTML detailu: priceId → { cena, standard } (texty, „1 155 Kč“).
 * standard = standardní cena Shoptetu (z ní Shoptet počítá slevu – akce i nižší ceník, např. velkoobchod).
 */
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
          // cena je řetězec JSON – jiné měny než Kč mají znak zapsaný escape sekvencí („\u20ac15,90“) → rozkódovat
          const text = (t) => {
            if (!t) return "";
            try {
              t = JSON.parse(`"${t}"`);
            } catch {
              /* necháme, jak je */
            }
            return t.replace(/\s+/g, " ").trim();
          };
          for (const m of html.matchAll(/"id":(\d+),"code":"(?:[^"\\]|\\.)*","price":"((?:[^"\\]|\\.)+)"(?:,"standardPrice":"((?:[^"\\]|\\.)+)")?/g))
            out.set(Number(m[1]), { cena: text(m[2]), standard: text(m[3]) });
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

/** Shoptet „swap-images“ (druhá fotka při najetí myší) – v návrhu není. */
function vypniDruhouFotku(karta) {
  karta.classList.remove("swap-images");
  const img = karta.querySelector("a.image img");
  img?.classList.remove("swap-image");
  img?.removeAttribute("data-next");
}

/** Merch: přepnutí fotky karty na fotku zvolené barvy. Vrací funkci ukaz(index), nebo null (jedna fotka). */
function fotkaVarianty(karta, produkt) {
  const fotky = produkt.fotky ?? [];
  const img = karta.querySelector("a.image img");
  const src = img?.getAttribute("src") ?? "";
  if (!img || fotky.length < 2 || !/\/detail\//.test(src)) return null;
  const zaklad = src.replace(/[^/]*$/, ""); // …/user/shop/detail/
  return (n) => {
    if (n == null || n < 0 || n >= fotky.length) return;
    img.removeAttribute("srcset");
    img.src = zaklad + fotky[n];
  };
}

/** „SAGE GREEN“ → „Sage green“ (barvy merche jsou ve Shoptetu verzálkami, návrh je píše větou) */
const nazevBarvy = (t) => (t === t.toLocaleUpperCase("cs") ? t.charAt(0) + t.slice(1).toLocaleLowerCase("cs") : t);

/**
 * moznosti (detail): barvy = merch jako dlaždice s fotkou (Figma Detail pro merch) místo selectu;
 * fotkaBarvy(index) → URL náhledu; ukazFotku(index) → přepnutí galerie na fotku barvy.
 */
function vylepsiKartu(karta, produkt, rezimShoptet, moznosti = {}) {
  if (karta.dataset.chKarta) return;
  karta.dataset.chKarta = "1";
  vypniDruhouFotku(karta);
  const ukazFotku = produkt.typ === "merch" ? (moznosti.ukazFotku ?? fotkaVarianty(karta, produkt)) : null;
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
  if (merch && moznosti.barvy) {
    fs.className = "ch-barvy";
    fs.replaceChildren(el("legend", "ch-barvy__nadpis", "Barevné varianty"));
    for (const v of varianty) {
      const label = el("label", "ch-barvy__volba");
      const input = fs.ownerDocument.createElement("input");
      input.type = "radio";
      input.name = `ch-barva-${guid}-${cisloKarty}`;
      input.value = String(v.priceId);
      input.checked = v === vychozi;
      const nazev = nazevBarvy(v.label);
      const obr = el("span", "ch-barvy__foto");
      const src = v.fotka != null ? moznosti.fotkaBarvy?.(v.fotka) : null;
      if (src) {
        const img = el("img", "");
        img.src = src;
        img.alt = "";
        img.width = img.height = 80;
        img.loading = "lazy";
        obr.append(img);
      }
      label.append(input, obr, el("span", "ch-barvy__nazev", v.skladem ? nazev : `${nazev} – ${v.dostupnost || "nedostupné"}`));
      fs.append(label);
    }
  } else if (merch) {
    const obal = el("label", "ch-barva");
    obal.append(el("span", "sr-only", `Barva – ${produkt.nazev}`));
    barva = el("select", "");
    for (const v of varianty) {
      const o = el("option", "", v.skladem ? nazevBarvy(v.label) : `${nazevBarvy(v.label)} – ${v.dostupnost || "nedostupné"}`);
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

  let cenyShoptet = null; // Map priceId → { cena, standard } (režim Shoptet)
  const zvolena = () =>
    varianty.find((v) => String(v.priceId) === (barva ? barva.value : fs.querySelector("input:checked")?.value));

  function nastavCenu(v) {
    cena.replaceChildren();
    nakup.querySelector(".ch-nakup__sleva")?.remove();
    // přeškrtnutá původní cena a štítek slevy: hlavní ceník z variants.json, jiný ceník / měna ze standardní ceny Shoptetu
    const prehled = rezimShoptet
      ? (() => {
          const c = cenyShoptet?.get(v.priceId);
          if (!c) return null;
          const n = cisloCeny(c.cena), s = cisloCeny(c.standard);
          return { text: c.cena, puvodni: s > n && n > 0 ? c.standard : null, sleva: s > n && n > 0 ? 1 - n / s : 0 };
        })()
      : { text: cenaText(v.cena), puvodni: v.cenaPuvodni > v.cena ? cenaText(v.cenaPuvodni) : null, sleva: v.cenaPuvodni > v.cena ? 1 - v.cena / v.cenaPuvodni : 0 };
    if (!prehled) return;
    // detail a jeho lišta: v košíku je tolik kusů, že platí množstevní sleva → cena za 1 ks po slevě (jako v košíku)
    const zaklad = prehled.text;
    if (karta.matches(".ch-detail-nakup, .ch-detail-lista")) {
      const ks = kosik().get(v.priceId)?.quantity ?? 0;
      const pomer = urovneSlev().filter((u) => u.od <= ks).at(-1)?.pomer ?? 1;
      if (pomer < 1) {
        const puvodni = prehled.puvodni ?? zaklad;
        prehled.text = nasobCenu(zaklad, pomer);
        prehled.puvodni = puvodni;
        prehled.sleva = 1 - cisloCeny(prehled.text) / cisloCeny(puvodni);
      }
    }
    const procent = Math.round(prehled.sleva * 100);
    const castka = el("span", "ch-nakup__castka", prehled.text);
    castka.dataset.zaklad = zaklad; // cena za 1 ks bez množstevní slevy – z ní počítá tabulka slev
    if (prehled.puvodni && procent >= 1) {
      const stitek = el("span", "ch-nakup__sleva", `−${procent} %`);
      const puvodni = el("s", "ch-nakup__puvodni", prehled.puvodni);
      puvodni.setAttribute("aria-label", `Původní cena ${prehled.puvodni}`);
      // detail (Figma): [cena │ přeškrtnutá nad štítkem] → štítek v obalu ceny; karta: štítek přes horní hranu tlačítka
      if (karta.classList.contains("ch-detail-nakup")) return cena.append(castka, puvodni, stitek);
      nakup.prepend(stitek);
      cena.append(puvodni);
    }
    cena.append(castka);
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

  if (moznosti.ceny) cenyShoptet = moznosti.ceny;
  else if (rezimShoptet) {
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
  jednoduchyNakup(tools, { priceId, cenaText, nazev, form });
}

/**
 * Nákup produktu bez variant: [cena | Do košíku] → po přidání [cena | − počet +]. Karta výpisu i detail produktu.
 * form = formulář Shoptetu (záloha, kdyby cartShared nebyl k dispozici).
 */
export function jednoduchyNakup(tools, { priceId, cenaText, nazev, form }) {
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
    if (!shoptet()?.addToCart) return form?.requestSubmit(); // záloha: formulář Shoptetu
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
  const priZmeneKosiku = () => (tools.isConnected ? prekresli() : prekreslitKarty.delete(priZmeneKosiku));
  prekreslitKarty.add(priZmeneKosiku);
  prekresli();
  return nakup;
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
      vypniDruhouFotku(karta);
      jednoduchaKarta(karta);
      continue;
    }
    // pojistka: cena „od“ vyrenderovaná Shoptetem pro tohoto zákazníka musí sedět s nejnižší cenou v JSON
    const odShoptet = Number(karta.querySelector("[data-micro-price]")?.dataset.microPrice);
    if (produkt.typ === "varianty") { // dárkový poukaz apod.: volba hodnoty jen na detailu, karta jako dosud
      vypniDruhouFotku(karta);
      continue;
    }
    if (!produkt.varianty.length) {
      vylepsiKartu(karta, produkt, false); // jen vypnutí druhé fotky
      jednoduchaKarta(karta);
      continue;
    }
    const odJson = Math.min(...produkt.varianty.map((v) => v.cena));
    const rezimShoptet = cenik !== HLAVNI_CENIK || !jeKc() || (odShoptet > 0 && Math.abs(odShoptet - odJson) > 0.5);
    vylepsiKartu(karta, produkt, rezimShoptet);
  }
}

/**
 * Detail produktu: stejný nákupní blok jako na kartě (gramáž, cena, Do košíku / − počet +, EUR, jiné ceníky).
 * koren musí obsahovat .p-in > .p-in-in (texty karty – na detailu skryté), .p-tools (nákup) a a.name (adresa detailu).
 */
export function nakupDetailu(koren, produkt, cenyNesedi = false, moznosti = {}) {
  // cenyNesedi: ceny v HTML detailu (mikrodata) ≠ variants.json (např. změna ceny v adminu před přegenerováním dat)
  // moznosti.ceny = ceny ze stránky detailu (Shoptet je vypsal tomuto zákazníkovi) → vždy aktuální, bez dalšího načítání
  const rezimShoptet = Boolean(moznosti.ceny) || cenyNesedi || priceListId() !== HLAVNI_CENIK || !jeKc();
  vylepsiKartu(koren, produkt, rezimShoptet, moznosti);
  koren.classList.remove("ch-karta"); // vzhled karty ne – jen její části (.ch-gramaz, .ch-nakup)
  return { rezimShoptet };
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
