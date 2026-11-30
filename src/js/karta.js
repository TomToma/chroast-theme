/**
 * Karta produktu ve výpisu: přepínač gramáže (radio) + tlačítko „cena | Do košíku“.
 *
 * - Párování: div.p[data-micro-identifier] = guid produktu ve variants.json.
 * - Bez JS / bez dat zůstává původní karta Shoptetu (odkazy gramáží vedou na detail) – progressive enhancement.
 * - Ceny: veřejný variants.json obsahuje jen hlavní ceník. Zákazník s jiným ceníkem (dataLayer customer.priceListId ≠ 1)
 *   nebo karta, kde cena „od“ od Shoptetu nesedí s JSON → ceny se načtou z detailu produktu (Shoptet je spočítá pro zákazníka).
 * - Vložení do košíku: shoptet.cartShared.addToCart({ priceId, amount }) – stejná cesta jako tlačítko na detailu (měření zůstává).
 */

import ikonaKosik from "../../assets/ikony/ikona-kosik.svg";

const HLAVNI_CENIK = 1;

// texty na kartě (Figma: chip přípravy, „Ovocná chuť“, štítek země česky)
const PRIPRAVA = { espresso: "Espresso", filtr: "Filtr", kancelar: "Do automatu" };
const CHUT = { "Sladké": "Sladká chuť", "Ovocné": "Ovocná chuť", "Exotické": "Exotická chuť" };
const ZEME = {
  Ethiopia: ["Etiopie", "etiopie"],
  Brazil: ["Brazílie", "brazilie"],
  Nicaragua: ["Nikaragua", "nikaragua"],
  "Costa Rica": ["Kostarika", "kostarika"],
  Colombia: ["Kolumbie", "kolumbie"],
  Peru: ["Peru", "peru"],
  Kenya: ["Keňa", "kena"],
  Indonesia: ["Indonésie", "indonesie"],
};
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

let dataPromise = null;
function nactiData(url) {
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

function vychoziVarianta(varianty) {
  const dostupne = varianty.filter((v) => v.skladem);
  const zdroj = dostupne.length ? dostupne : varianty;
  return zdroj.reduce((nej, v) =>
    Math.abs((v.gramy ?? 0) - PREFEROVANA_GRAMAZ) < Math.abs((nej.gramy ?? 0) - PREFEROVANA_GRAMAZ) ? v : nej,
  );
}

function vylepsiKartu(karta, produkt, rezimShoptet) {
  if (karta.dataset.chKarta) return;
  karta.dataset.chKarta = "1";
  const varianty = produkt.varianty;
  if (!varianty.length) return;

  const guid = produkt.guid;
  const vychozi = vychoziVarianta(varianty);
  const wrapper = karta.querySelector(".widget-parameter-wrapper") ?? karta.querySelector(".p-in");
  const tools = karta.querySelector(".p-tools");
  if (!wrapper || !tools) return;

  karta.classList.add("ch-karta");

  // štítek země na obrázku (absolutně umístěný → bez posunu layoutu)
  const zeme = ZEME[produkt.zeme];
  const obrazek = karta.querySelector("a.image");
  if (zeme && obrazek) {
    const stitek = document.createElement("span");
    stitek.className = `ch-zeme ch-zeme--${zeme[1]}`;
    stitek.textContent = zeme[0];
    obrazek.append(stitek);
  }

  // chip přípravy + chuť (místo rezervuje CSS: .p-in-in má min-height)
  const meta = document.createElement("div");
  meta.className = "ch-meta";
  if (PRIPRAVA[produkt.priprava]) {
    const chip = document.createElement("span");
    chip.className = "ch-chip";
    chip.textContent = PRIPRAVA[produkt.priprava];
    meta.append(chip);
  }
  if (produkt.chut.length) {
    const chut = document.createElement("p");
    chut.className = "ch-chut";
    chut.textContent = produkt.chut.map((c) => CHUT[c] ?? c).join(", ");
    meta.append(chut);
  }
  karta.querySelector(".p-in-in")?.append(meta);

  // přepínač gramáže
  const fs = document.createElement("fieldset");
  fs.className = "ch-gramaz";
  const legend = document.createElement("legend");
  legend.className = "sr-only";
  legend.textContent = `Velikost balení – ${produkt.nazev}`;
  fs.append(legend);
  for (const v of varianty) {
    const label = document.createElement("label");
    label.className = "ch-gramaz__volba";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `ch-gramaz-${guid}`;
    input.value = String(v.priceId);
    input.checked = v === vychozi;
    input.disabled = !v.skladem;
    const text = document.createElement("span");
    text.textContent = v.label;
    label.append(input, text);
    fs.append(label);
  }

  const cenaKg = document.createElement("p");
  cenaKg.className = "ch-cena-kg";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn ch-do-kosiku";
  const btnCena = document.createElement("span");
  btnCena.className = "ch-do-kosiku__cena";
  const btnText = document.createElement("span");
  btnText.className = "ch-do-kosiku__text";
  btnText.textContent = "Do košíku";
  const btnIkona = document.createElement("span");
  btnIkona.className = "ch-ikona";
  btnIkona.setAttribute("aria-hidden", "true");
  btnIkona.innerHTML = ikonaKosik; // vlastní SVG z repa (Figma), ne vstup od uživatele
  const btnPrava = document.createElement("span");
  btnPrava.className = "ch-do-kosiku__akce";
  btnPrava.append(btnIkona, btnText);
  btn.append(btnCena, btnPrava);

  wrapper.classList.add("ch-enhanced");
  wrapper.append(fs, cenaKg);
  tools.classList.add("ch-enhanced");
  tools.append(btn);

  let cenyShoptet = null; // Map priceId → text (režim Shoptet)
  const zvolena = () => varianty.find((v) => String(v.priceId) === fs.querySelector("input:checked")?.value);

  function prekresli() {
    const v = zvolena();
    if (!v) {
      btn.disabled = true;
      btnCena.textContent = "";
      btnText.textContent = "Nejdříve si vyberte balíček";
      cenaKg.textContent = "";
      return;
    }
    btn.disabled = !v.skladem;
    btn.dataset.priceId = String(v.priceId);
    btnText.textContent = v.skladem ? "Do košíku" : v.dostupnost || "Nedostupné";
    if (rezimShoptet) {
      btnCena.textContent = cenyShoptet?.get(v.priceId) ?? "";
      cenaKg.textContent = ""; // cenu/kg u individuálních ceníků zatím nepočítáme z textu
    } else {
      btnCena.textContent = cenaText(v.cena);
      cenaKg.textContent = v.cenaZaKg ? `${cenaText(v.cenaZaKg)} / kg` : "";
    }
  }

  fs.addEventListener("change", prekresli);
  btn.addEventListener("click", () => {
    const priceId = Number(btn.dataset.priceId);
    if (!priceId || !window.shoptet?.cartShared?.addToCart) {
      // záloha: na detail se zvolenou variantou
      window.location.href = karta.querySelector("a.name")?.href ?? window.location.href;
      return;
    }
    window.shoptet.cartShared.addToCart({ priceId, amount: 1 });
  });

  if (rezimShoptet) {
    const url = karta.querySelector("a.name")?.href;
    if (url)
      nactiCenyZDetailu(url).then((mapa) => {
        cenyShoptet = mapa;
        prekresli();
      });
  }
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
    if (!produkt) continue;
    // pojistka: cena „od“ vyrenderovaná Shoptetem pro tohoto zákazníka musí sedět s nejnižší cenou v JSON
    const odShoptet = Number(karta.querySelector("[data-micro-price]")?.dataset.microPrice);
    const odJson = Math.min(...produkt.varianty.map((v) => v.cena));
    const rezimShoptet = cenik !== HLAVNI_CENIK || (odShoptet > 0 && Math.abs(odShoptet - odJson) > 0.5);
    vylepsiKartu(karta, produkt, rezimShoptet);
  }
}

export function initKarty(dataUrl) {
  const spust = () => vylepsiVypis(dataUrl);
  spust();
  // Shoptet po AJAX změně obsahu (filtrování, stránkování, „načíst další“) vyvolá tuto událost
  document.addEventListener("ShoptetDOMPageContentLoaded", spust);
  document.addEventListener("ShoptetDOMContentLoaded", spust);
}
