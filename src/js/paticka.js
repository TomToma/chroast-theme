/**
 * Patička – texty nativního prvku Newsletter podle Figmy (Footer mobil / Footer).
 * Formulář zůstává Shoptetu (odeslání, ochrana proti spamu); měníme jen texty a doplníme větu o souhlasu.
 * Patička je pod ohybem stránky → změna textů po načtení nezpůsobí posun obsahu v zorném poli.
 */

const TEXTY = {
  nadpis: "Novinky do mailu",
  popis: "Nový kafe, akce a pražírenský novinky. Žádnej spam.",
  placeholder: "Tvůj e-mail",
  tlacitko: "Odebírat",
  souhlasUrl: "/podminky-ochrany-osobnich-udaju/",
};

export function initPaticka() {
  const blok = document.querySelector("#footer .custom-footer__newsletter");
  if (!blok || blok.dataset.ch) return;
  blok.dataset.ch = "1";

  const nadpis = blok.querySelector(".pageElement__heading span") ?? blok.querySelector(".pageElement__heading");
  if (nadpis) nadpis.textContent = TEXTY.nadpis;
  const popis = blok.querySelector(".newsletter-header p");
  if (popis) popis.textContent = TEXTY.popis;

  const form = blok.querySelector("form.subscribe-form");
  if (!form) return;
  const email = form.querySelector('input[type="email"]');
  if (email) email.placeholder = TEXTY.placeholder;
  const tlacitko = form.querySelector('button[type="submit"]');
  if (tlacitko) tlacitko.textContent = TEXTY.tlacitko;

  if (!blok.querySelector(".ch-newsletter-souhlas")) {
    const p = document.createElement("p");
    p.className = "ch-newsletter-souhlas";
    const a = document.createElement("a");
    a.href = TEXTY.souhlasUrl;
    a.textContent = "zpracováním osobních údajů";
    p.append("Odesláním souhlasíš se ", a, " pro zasílání novinek. Odhlásit se můžeš kdykoli.");
    form.after(p);
  }
}
