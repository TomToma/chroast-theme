/**
 * Patička – texty nativního prvku Newsletter podle Figmy (Footer mobil / Footer).
 * Formulář zůstává Shoptetu (odeslání, ochrana proti spamu); měníme jen texty.
 * Větu o souhlasu vypisuje Shoptet sám (Zabezpečení obchodu → Nastavení souhlasů → Textový souhlas).
 * Patička je pod ohybem stránky → změna textů po načtení nezpůsobí posun obsahu v zorném poli.
 * Přepínače jazyka a měny (Figma 17. 12.: v posledním sloupci patičky): Shoptet je má v horní liště, kterou v hlavičce
 * nepoužíváme → do patičky dáme nativní <select> s odkazy Shoptetu (změna = přechod na odkaz, zbytek dělá Shoptet).
 *   Měna: odkazy …/changeCurrency/ z rozbalovací nabídky; jazyk: <link rel="alternate" hreflang> (jen když je víc jazyků).
 */

const JAZYKY = { cs: "Česky", en: "English", sk: "Slovensky", de: "Deutsch", pl: "Polski", hu: "Magyar" };

function vyber(popisek, moznosti, vybrana) {
  const label = document.createElement("label");
  const select = document.createElement("select");
  select.setAttribute("aria-label", popisek);
  for (const { text, url } of moznosti) {
    const o = new Option(text, url, false, text === vybrana || url === vybrana);
    select.add(o);
  }
  select.addEventListener("change", () => { location.href = select.value; });
  label.append(select);
  return label;
}

function prepinace() {
  const nav = document.querySelector("#footer .ch-paticka-odkazy");
  if (!nav || nav.querySelector(".ch-paticka-prepinace") || !nav.querySelector(":scope > ul + ul")) return;
  const box = document.createElement("div");
  box.className = "ch-paticka-prepinace";

  const jazyky = [...document.querySelectorAll('link[rel="alternate"][hreflang]')]
    .filter((l) => l.hreflang !== "x-default")
    .map((l) => ({ kod: l.hreflang.slice(0, 2), url: l.href }));
  if (jazyky.length > 1) {
    const ted = (document.documentElement.lang || "cs").slice(0, 2);
    const moznosti = jazyky.map((j) => ({ text: JAZYKY[j.kod] ?? j.kod.toUpperCase(), url: j.url }));
    box.append(vyber("Jazyk", moznosti, JAZYKY[ted] ?? ted.toUpperCase()));
  }

  const meny = [...document.querySelectorAll('a[href*="/action/Currency/changeCurrency/"]')]
    .map((a) => ({ text: a.textContent.trim(), url: a.getAttribute("href") }))
    .filter((m, i, vse) => m.text && vse.findIndex((x) => x.text === m.text) === i);
  if (meny.length > 1) {
    // aktuální měna z dataLayer (tlačítko v horní liště Shoptetu nemusí odpovídat) → vybrat odkaz s jejím kódem
    const kod = window.dataLayer?.[0]?.shoptet?.currency ?? "CZK";
    const ted = meny.find((m) => m.url.includes(`currencyCode=${kod}`))?.url;
    box.append(vyber("Měna", meny, ted));
  }
  if (box.childElementCount) nav.append(box);
}

const TEXTY = {
  nadpis: "Novinky do mailu",
  popis: "Nový kafe, akce a pražírenský novinky. Žádnej spam.",
  placeholder: "Tvůj e-mail",
  tlacitko: "Odebírat",
};

export function initPaticka() {
  prepinace();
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
}
