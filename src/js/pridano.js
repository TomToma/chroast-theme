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

const jeDesktop = () => matchMedia("(min-width: 768px)").matches;

/* Panel začíná pod hlavičkou. Nad ní může být informační lišta, která při posunu stránky odjede → horní hranu
   bereme ze skutečné polohy hlavičky (CSS proměnná) a hlídáme ji, dokud je okno otevřené. */
function hornHrana() {
  const h = document.querySelector("#header");
  if (!h) return;
  const spodek = Math.max(0, Math.round(h.getBoundingClientRect().bottom));
  document.documentElement.style.setProperty("--ch-pridano-top", `${spodek}px`);
}

/* Desktop: panel vyjede zprava (uživatel 13. 12.). Colorbox okno nejdřív zobrazí skryté (měří ho) a odkryje později →
   hned po vložení obsahu (ještě před vykreslením) ho odsuneme vpravo a animaci spustíme, až je opravdu vidět.
   translate (ne transform – ten CSS přebíjí !important). Mobil beze změny. */
function vyjed(colorbox) {
  if (!jeDesktop() || matchMedia("(prefers-reduced-motion: reduce)").matches || !colorbox.animate) return;
  colorbox.style.translate = "100% 0";
  const konec = performance.now() + 2000;
  const zkus = () => {
    const s = getComputedStyle(colorbox);
    const videt = s.display !== "none" && s.visibility === "visible" && Number(s.opacity) > 0.5;
    if (videt || performance.now() > konec) {
      colorbox.style.translate = "";
      if (videt) {
        // rovnoměrnější dojezd než výrazné „ease“ (to urazilo půl cesty za 50 ms a vypadalo jako pouhé zobrazení)
        colorbox.animate([{ translate: "100% 0" }, { translate: "0 0" }], { duration: 700, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)" });
      }
    } else requestAnimationFrame(zkus);
  };
  requestAnimationFrame(zkus);
}

function upravOkno() {
  const okno = document.querySelector("#colorbox .advanced-order:not([data-ch])");
  if (!okno) return;
  const colorbox = okno.closest("#colorbox");
  hornHrana();
  if (colorbox && !colorbox.dataset.chVyjelo) {
    colorbox.dataset.chVyjelo = "1"; // jednou na otevření (přidání z doporučení v otevřeném okně = jen nový obsah)
    vyjed(colorbox);
  }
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

  // mobil (Figma 17. 12.): „Zpět“ vedle Nákupního košíku – „ do obchodu“ schová CSS pod 768 px
  const zpet = tlacitka?.querySelector(".next-step-back");
  const textZpet = zpet && [...zpet.childNodes].find((n) => n.nodeType === 3 && /Zpět do obchodu/i.test(n.textContent));
  if (textZpet) {
    // jeden prvek (tlačítko je flex s mezerou – samostatný <span> by dal dvojitou mezeru)
    const text = document.createElement("span");
    const konec = document.createElement("span");
    konec.className = "ch-pridano__dlouhe";
    konec.textContent = " do obchodu";
    text.append(textZpet.textContent.trim().replace(/\s*do obchodu$/i, ""), konec);
    textZpet.replaceWith(text);
  }

  const doporuceni = okno.querySelector(".advanced-order-suggestion");
  if (doporuceni) doporuceni.textContent = "K tomu si přikup";
}

export function initPridano() {
  document.addEventListener("click", zapamatujFoto, true);
  // obsah okna zachytit hned po vložení (MutationObserver běží před vykreslením) – události Shoptetu chodí pozdě
  new MutationObserver(() => {
    if (document.getElementById("colorbox")?.querySelector(".advanced-order:not([data-ch])")) upravOkno();
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("ShoptetDOMContentLoaded", upravOkno); // pojistka
  const jq = window.jQuery;
  jq?.(document).on("cbox_closed", () => delete document.querySelector("#colorbox")?.dataset.chVyjelo); // příště zase vyjet
  window.addEventListener(
    "scroll",
    () => {
      if (document.querySelector("#colorbox[data-ch-vyjelo]")) hornHrana();
    },
    { passive: true },
  );
}
