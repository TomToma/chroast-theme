/**
 * Okna z hlavičky (viz okna.css).
 *  - Přihlášení: křížek; přihlášení i náhled košíku se zavřou klikem na ztmavení (Esc umí Shoptet sám, klik mimo okno jen na desktopu).
 *  - Náhled košíku: ukazatel dopravy zdarma. Shoptet vypíše jen „Objednejte ještě za X Kč…“;
 *    podíl = cena košíku / (cena košíku + X), takže hranice není v kódu natvrdo.
 *    Shoptet obsah náhledu po každé změně košíku překreslí (AJAX) → hlídáme MutationObserverem.
 *  - Prázdný košík: Shoptet při najetí na prázdný košík nic neotevře, Figma (Košík - hover - prázdný) ale panel má
 *    → vlastní panel .ch-kosik-prazdny (jen počítač s myší; na dotyku ťuknutí vede rovnou do košíku). Jen česky.
 */

const cislo = (text) => {
  const n = parseFloat((text ?? "").replace(/[^\d,.-]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

const zavritOkna = () => {
  if (window.shoptet?.global?.hideContentWindows) window.shoptet.global.hideContentWindows();
};

function krizekPrihlaseni() {
  const okno = document.querySelector("#login .popup-widget-inner");
  if (!okno || okno.querySelector(".ch-okno-zavrit")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ch-okno-zavrit";
  btn.setAttribute("aria-label", "Zavřít");
  btn.addEventListener("click", zavritOkna);
  okno.prepend(btn);
}

function ukazatelDopravy() {
  const blok = document.querySelector("#cart-widget .cart-free-shipping");
  if (!blok) return;
  const silne = blok.querySelectorAll("strong");
  const zbyva = silne.length > 1 ? cislo(silne[0].textContent) : 0; // „Dopravu máte zdarma!“ = jediný <strong>
  const cena = cislo(document.querySelector("#header .cart-count .cart-price")?.textContent);
  let podil = zbyva === 0 ? 1 : cena / (cena + zbyva);
  if (!Number.isFinite(podil)) return;
  podil = Math.min(1, Math.max(0, podil));

  blok.classList.toggle("ch-zdarma", podil >= 1);
  let ukazatel = blok.querySelector(".ch-doprava-ukazatel");
  if (!ukazatel) {
    ukazatel = document.createElement("div");
    ukazatel.className = "ch-doprava-ukazatel";
    ukazatel.setAttribute("aria-hidden", "true"); // informaci nese text Shoptetu
    ukazatel.append(document.createElement("span"));
    blok.append(ukazatel);
  }
  ukazatel.firstElementChild.style.setProperty("--podil", podil.toFixed(3));
}

function prazdnyKosik() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (!(document.documentElement.lang || "cs").startsWith("cs")) return;
  const odkaz = document.querySelector("#header .navigation-buttons > a.cart-count");
  const kam = document.querySelector(".user-action .user-action-in");
  if (!odkaz || !kam) return;

  const panel = document.createElement("aside");
  panel.className = "ch-kosik-prazdny";
  panel.setAttribute("aria-hidden", "true"); // informaci nese odkaz košíku („Prázdný košík“)
  panel.innerHTML =
    '<div><p class="ch-kosik-prazdny__nadpis">Váš košík je prázdný</p>' +
    '<p class="ch-kosik-prazdny__text">Pokud si nevíte rady s výběrem, neváhejte nás kontaktovat. Naši specialisté vám poradí.</p></div>';
  kam.append(panel);

  const trida = "ch-kosik-prazdny-visible";
  let casovac;
  const ukaz = () => {
    clearTimeout(casovac);
    if (odkaz.classList.contains("full")) return; // plný košík otevírá Shoptet
    document.body.classList.add(trida);
  };
  const skryj = () => {
    clearTimeout(casovac);
    casovac = setTimeout(() => document.body.classList.remove(trida), 150);
  };
  odkaz.addEventListener("mouseenter", ukaz);
  odkaz.addEventListener("mouseleave", skryj);
  panel.addEventListener("mouseenter", () => clearTimeout(casovac));
  panel.addEventListener("mouseleave", skryj);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove(trida); });
}

export function initOkna() {
  krizekPrihlaseni();
  prazdnyKosik();

  // Klik na ztmavení (body::after → cíl je body) zavře přihlášení, náhled košíku i hledání. Na desktopu to Shoptet umí sám,
  // na mobilu ne (ťuknutí mimo okno nic nedělalo / proklikl se banner pod ztmavením).
  document.addEventListener("click", (e) => {
    const t = document.body.classList;
    if (e.target === document.body && (t.contains("login-window-visible") || t.contains("cart-window-visible") || t.contains("search-window-visible"))) zavritOkna();
  });

  const kosik = document.querySelector("#cart-widget");
  if (!kosik) return;
  ukazatelDopravy();
  let ceka = false;
  new MutationObserver(() => {
    if (ceka) return;
    ceka = true;
    requestAnimationFrame(() => { ceka = false; ukazatelDopravy(); });
  }).observe(kosik, { childList: true, subtree: true });
}
