/**
 * Výpis kategorie – texty počtů podle Figmy:
 *   nad kartami „17 položek“ (Shoptet: „17 položek celkem“),
 *   pod kartami „Zobrazeno 14 z 17 položek“ (Shoptet: „17 položek celkem“).
 * Shoptet po AJAX filtrování výpis překresluje → znovu na ShoptetDOMPageContentLoaded.
 */
const tvar = (n) => (n === 1 ? "položka" : n >= 2 && n <= 4 ? "položky" : "položek");

function upravPocty() {
  const nahore = document.querySelector(".listItemsTotal");
  const dole = document.querySelector(".listingControls .itemsTotal");
  const celkem = Number((nahore ?? dole)?.querySelector("strong")?.textContent.replace(/\s/g, ""));
  if (!Number.isFinite(celkem) || !celkem) return;
  if (nahore && !nahore.dataset.ch) {
    nahore.dataset.ch = "1";
    nahore.textContent = `${celkem} ${tvar(celkem)}`;
  }
  if (dole) {
    const zobrazeno = document.querySelectorAll("#products > .product").length;
    dole.textContent = `Zobrazeno ${zobrazeno} z ${celkem} ${celkem === 1 ? "položky" : "položek"}`;
  }
}

export function initVypis() {
  if (!document.body.classList.contains("type-category")) return;
  upravPocty();
  document.addEventListener("ShoptetDOMPageContentLoaded", upravPocty);
}
