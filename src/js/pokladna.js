/**
 * Pokladna – krok „Doprava a platba“ (body.in-krok-1): drobné úpravy textů podle Figmy.
 *  - „Osobní odběr - Malé náměstí…“: adresa za pomlčkou menším písmem (span .ch-adresa).
 *  - Rekapitulace: popisky bez dvojtečky („Celkem za zboží“, „Způsob dopravy“, „Platba“).
 * Shoptet rekapitulaci po změně dopravy/platby přepisuje → MutationObserver; úpravy jsou opakovatelné.
 */
function adresyOdberu() {
  for (const b of document.querySelectorAll("#order-shipping-methods .shipping-billing-name:not([data-ch])")) {
    b.dataset.ch = "1";
    const text = b.textContent;
    const i = text.indexOf(" - ");
    if (i < 0) continue;
    const adresa = document.createElement("span");
    adresa.className = "ch-adresa";
    adresa.textContent = text.slice(i + 1);
    b.textContent = text.slice(0, i + 1);
    b.append(adresa);
  }
}

function bezDvojtecek(koren) {
  const sel = ".order-summary-item.helper strong, .recapitulation-shipping-billing-label";
  for (const e of koren.querySelectorAll(sel)) {
    const t = e.textContent.trim();
    if (t.endsWith(":")) e.textContent = t.slice(0, -1);
  }
}

export function initPokladna() {
  if (!document.body.classList.contains("in-krok-1")) return;
  adresyOdberu();
  const rekap = document.querySelector("#summary-box");
  if (!rekap) return;
  bezDvojtecek(rekap);
  new MutationObserver(() => bezDvojtecek(rekap)).observe(rekap, { childList: true, subtree: true });
}
