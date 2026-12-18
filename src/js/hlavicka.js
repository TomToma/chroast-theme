/**
 * Hlavička jako na miton.cz (uživatel 18. 12., Figma Note_8): při posunu dolů odjede nahoru, při posunu nahoru se vrátí.
 * Zůstává vidět nahoře na stránce a když je otevřené menu, hledání, přihlášení nebo košík.
 * Stav = třída body.ch-hl-schovana, posun dělá CSS (components/hlavicka.css).
 */
const OTEVRENO = [
  "navigation-window-visible",
  "search-window-visible",
  "login-window-visible",
  "cart-window-visible",
  "menu-helper-visible",
  "ch-kosik-prazdny-visible",
];
const PRAH = 8; // px – drobné chvění kolečka / prstu nic nepřepíná

export function initHlavicka() {
  const header = document.querySelector("#header");
  if (!header || document.body.dataset.chHlavicka) return;
  document.body.dataset.chHlavicka = "1";
  const b = document.body;
  let posledni = scrollY;
  let ceka = false;

  const nastav = (schovat) => b.classList.toggle("ch-hl-schovana", schovat);

  function krok() {
    ceka = false;
    const y = Math.max(0, scrollY);
    const rozdil = y - posledni;
    if (Math.abs(rozdil) < PRAH) return;
    posledni = y;
    const otevreno = OTEVRENO.some((t) => b.classList.contains(t)) || header.contains(document.activeElement);
    // nahoře (hlavička ještě v původní poloze nad informační lištou) nikdy neschovávat
    // (offsetTop ukotveného prvku se mění s posunem → výšku lišty nad hlavičkou bereme z lišty samotné)
    const nahore = y <= (document.querySelector(".site-msg.information")?.offsetHeight ?? 0) + header.offsetHeight;
    nastav(rozdil > 0 && !nahore && !otevreno);
  }

  addEventListener("scroll", () => {
    if (!ceka) {
      ceka = true;
      requestAnimationFrame(krok);
    }
  }, { passive: true });
  // otevření okna (menu, hledání…) hlavičku hned vrátí
  new MutationObserver(() => {
    if (OTEVRENO.some((t) => b.classList.contains(t))) nastav(false);
  }).observe(b, { attributes: true, attributeFilter: ["class"] });
  header.addEventListener("focusin", () => nastav(false));
}
