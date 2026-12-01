/**
 * Filtry Chuť a Země původu jako štítky (Figma: Chut, Select lokalita).
 * - Země: Shoptet u barevných hodnot dává název jen do atributu / .sr-only → vypíšeme ho do štítku (název + počet zvlášť).
 * - Přidá štítek „Celý svět“ (země) a „Vše“ (chuť) = odkaz na výpis bez daného filtru.
 * Shoptet filtry po AJAX filtrování překresluje → spouští se znovu na ShoptetDOMPageContentLoaded.
 */

const VSE = { 53: "Vše", 64: "Celý svět" }; // id parametrů na testu: 53 = Chuť, 64 = Země původu

/** „Etiopie (5)“ → ["Etiopie", "5"] */
function rozdel(text) {
  const m = (text ?? "").trim().match(/^(.*?)\s*\((\d+)\)$/);
  return m ? [m[1], m[2]] : [(text ?? "").trim(), ""];
}

function nazvyZemi(sekce) {
  for (const label of sekce.querySelectorAll("label.advanced-parameter:not([data-ch])")) {
    label.dataset.ch = "1";
    // bublina Shoptetu („Etiopie (5)“) – název je už ve štítku, bez stylů by se vykreslila přes nadpis
    const inner = label.querySelector(".advanced-parameter-inner");
    if (inner) {
      inner.classList.remove("show-tooltip");
      inner.removeAttribute("data-original-title");
      inner.removeAttribute("title");
    }
    const zdroj = label.querySelector(".sr-only")?.textContent ?? label.querySelector("[data-original-title]")?.dataset.originalTitle;
    const [nazev, pocet] = rozdel(zdroj);
    if (!nazev) continue;
    const span = document.createElement("span");
    span.className = "ch-filtr-nazev";
    span.setAttribute("aria-hidden", "true"); // čtečka přečte .sr-only (zůstává v DOM)
    span.textContent = nazev;
    if (pocet) {
      const p = document.createElement("span");
      p.className = "ch-filtr-pocet";
      p.textContent = ` ${pocet}`;
      span.append(p);
    }
    label.querySelector(".sr-only")?.before(span);
  }
}

function stitekVse(sekce, id) {
  const fieldset = sekce.querySelector("fieldset");
  if (!fieldset || fieldset.querySelector(".ch-filtr-vse")) return;
  const url = new URL(window.location.href);
  const aktivni = !url.searchParams.has(`pv${id}`);
  url.searchParams.delete(`pv${id}`);
  url.searchParams.delete("page");
  const a = document.createElement("a");
  a.className = "ch-filtr-vse" + (aktivni ? " is-active" : "");
  a.href = url.pathname + url.search;
  if (aktivni) a.setAttribute("aria-current", "true");
  a.textContent = VSE[id];
  fieldset.prepend(a);
}

function vylepsiFiltry() {
  for (const [id] of Object.entries(VSE)) {
    const sekce = document.querySelector(`.filter-section-parametric-id-${id}`);
    if (!sekce) continue;
    if (id === "64") nazvyZemi(sekce);
    stitekVse(sekce, id);
  }
}

export function initFiltry() {
  vylepsiFiltry();
  document.addEventListener("ShoptetDOMPageContentLoaded", vylepsiFiltry);
  document.addEventListener("ShoptetDOMContentLoaded", vylepsiFiltry);
}
