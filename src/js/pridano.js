/**
 * Okno „Přidáno do košíku“ (Shoptet: colorbox s .advanced-order) podle Figmy (Košík → Přidat do košíku, mobil i desktop).
 * Shoptet vypíše nadpis, název, dopravu zdarma (text + .price-range), tlačítka a „Ostatní zákazníci také nakoupili“ s kartami.
 * Doplníme:
 *  - mátovou hlavičku (obal .ch-pridano kolem horní části – v HTML Shoptetu jsou to sourozenci),
 *  - fotku přidaného produktu s fajfkou (Shoptet ji neposílá → bereme ji z karty / detailu, na který se klikl),
 *  - nadpis doporučení „K tomu si přikup“.
 */
let posledniFoto = null;

function zapamatujFoto(e) {
  const t = e.target.closest?.(".ch-do-kosiku, .ch-pocet__plus, .add-to-cart-button, [data-testid='buttonAddToCart']");
  if (!t) return;
  const karta = t.closest(".p");
  const img = karta
    ? karta.querySelector("a.image img")
    : document.querySelector(".p-detail .p-image img, .p-image-wrapper img, .p-main-image img");
  posledniFoto = img ? img.currentSrc || img.src : null;
}

/* záloha: karta se stejným názvem kdekoli na stránce (např. přidání z jiného místa) */
function fotoPodleNazvu(nazev) {
  const n = nazev.trim().toLowerCase();
  for (const a of document.querySelectorAll(".p a.name")) {
    if (a.closest("#colorbox")) continue;
    if (a.textContent.trim().toLowerCase() === n) {
      const img = a.closest(".p")?.querySelector("a.image img");
      if (img) return img.currentSrc || img.src;
    }
  }
  return null;
}

function upravOkno() {
  const okno = document.querySelector("#colorbox .advanced-order:not([data-ch])");
  if (!okno) return;
  okno.dataset.ch = "1";

  const nadpis = okno.querySelector(":scope > .h1:not(.advanced-order-suggestion)");
  const nazev = okno.querySelector(":scope > .h2");
  const extra = okno.querySelector(":scope > .extras-wrap");
  const tlacitka = okno.querySelector(":scope > .advancedOrder__buttons");

  const hlavicka = document.createElement("div");
  hlavicka.className = "ch-pridano";
  const produkt = document.createElement("div");
  produkt.className = "ch-pridano__produkt";

  const foto = document.createElement("span");
  foto.className = "ch-pridano__foto";
  const src = posledniFoto ?? (nazev ? fotoPodleNazvu(nazev.firstChild?.textContent ?? "") : null);
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.width = img.height = 56;
    foto.append(img);
  } else foto.classList.add("ch-pridano__foto--bez");
  posledniFoto = null;

  const texty = document.createElement("div");
  texty.className = "ch-pridano__texty";
  texty.append(...[nadpis, nazev].filter(Boolean));
  produkt.append(foto, texty);
  hlavicka.append(produkt, ...[extra, tlacitka].filter(Boolean));
  okno.prepend(hlavicka);

  // ukazatel dopravy pod text (Shoptet ho má uvnitř textového <span>)
  const doprava = extra?.querySelector(".extra.delivery");
  const rozsah = doprava?.querySelector(".price-range");
  if (rozsah) {
    rozsah.setAttribute("aria-hidden", "true");
    doprava.append(rozsah);
  }

  const doporuceni = okno.querySelector(".advanced-order-suggestion");
  if (doporuceni) doporuceni.textContent = "K tomu si přikup";
}

export function initPridano() {
  document.addEventListener("click", zapamatujFoto, true);
  document.addEventListener("ShoptetDOMContentLoaded", upravOkno);
  window.jQuery?.(document).on("cbox_complete", upravOkno);
}
