/**
 * Hlavní stránka (Figma Homepage). Sekce stavíme z toho, co vypíše Shoptet (obsah se dál mění v adminu):
 *  - úvod: HTML Carousel s .ch-hero (HTML v docs/internal/hp-uvod.html), vzhled jen v CSS
 *  - pruh výhod: bannery Konkurenční výhody (jen CSS)
 *  - Nejčerstvější zrnka / Radosti: skupiny produktů na HP → sekce s nadpisem a tlačítkem na kategorii
 *  - O nás: Úvodní text (jen CSS)
 *  - Z blogu: články na domovské stránce (Nastavení rubriky Blog) → sekce s tlačítkem Všechny články
 *  - Co o nás říkají: recenze ze skryté stránky /hlavni-stranka-recenze/ (H2 jméno, text, „5/5“)
 *  - Instagram: prvek Shoptetu „Instagram“ v levém sloupci (rozvržení HP = dva sloupce; sloupec skrytý v CSS).
 *    Na testu (zaheslovaný e-shop) vypisuje Shoptet fotky jen přihlášenému správci.
 * Pořadí sekcí určuje CSS (order v uvod.css), ne pořadí v adminu.
 */
const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
const ocisti = (t) => (t ?? "").replace(/[\s\u00a0]+/g, " ").trim();

// tlačítko u skupiny produktů podle nadpisu skupiny (nadpis se mění v adminu; id skupin se na produkci liší)
const ODKAZY_SKUPIN = [
  [/zrnk|káv/i, "Všechny kávy", "/kava/", "kava"],
  [/radost/i, "Kouknout na všechno", "/ostatni/", "radosti"],
];
const RECENZE_URL = "/hlavni-stranka-recenze/";

/** Sekce: nadpis H2 + tlačítko (desktop vpravo od nadpisu, mobil pod obsahem) + obsah. */
function sekce(trida, nadpis, odkaz, ...obsah) {
  const s = el("section", `ch-uvod-sekce ${trida}`);
  const id = `${trida}-nadpis`;
  s.setAttribute("aria-labelledby", id);
  const h2 = el("h2", "ch-uvod-sekce__nadpis", nadpis);
  h2.id = id;
  s.append(h2);
  if (odkaz) {
    const a = el("a", "ch-uvod-sekce__vse ch-tlacitko-obrys", odkaz.text);
    a.href = odkaz.href;
    if (odkaz.externi) {
      a.target = "_blank";
      a.rel = "noopener";
    }
    s.append(a);
  }
  s.append(...obsah);
  return s;
}

function skupinyProduktu() {
  for (const titulek of document.querySelectorAll("main#content > .homepage-group-title[class*='homepage-products-heading-']")) {
    const id = titulek.className.match(/homepage-products-heading-(\d+)/)?.[1];
    const blok = id && document.getElementById(`products-${id}`);
    if (!blok) continue;
    const nadpis = ocisti(titulek.textContent);
    const [, text, href, klic] = ODKAZY_SKUPIN.find(([re]) => re.test(nadpis)) ?? [null, null, null, `skupina-${id}`];
    titulek.replaceWith(sekce(`ch-uvod-produkty ch-uvod-produkty--${klic}`, nadpis, text && { text, href }, blok, ovladaniPasu(blok, "Produkt")));
  }
}

function blog() {
  const obal = document.querySelector("main#content > .homepage-blog-wrapper");
  if (!obal || obal.closest(".ch-uvod-sekce")) return;
  obal.querySelector(":scope > .homepage-group-title")?.remove();
  const href = [...document.querySelectorAll("#navigation a")].find((a) => /^blog$/i.test(ocisti(a.textContent)))?.getAttribute("href") ?? "/blog/";
  const misto = el("div", "");
  obal.before(misto);
  misto.replaceWith(sekce("ch-uvod-blog", "Z blogu", { text: "Všechny články", href }, obal));
}

/** Posuvný pás karet: tečky (jedna na kartu) a šipky; když se vše vejde, ovládání se skryje. */
function ovladaniPasu(pas, popis) {
  const ovl = el("div", "ch-pas-ovladani");
  ovl.hidden = true;   // zobrazí ResizeObserver, až když se obsah nevejde (jinak by na desktopu poskočila stránka)
  // poloha karty v pásu (pás může, ale nemusí být offsetParent karet)
  const x = (k) => (k.offsetParent === pas ? k.offsetLeft : k.offsetLeft - pas.offsetLeft);
  const tecky = el("div", "ch-pas-tecky");
  const karty = [...pas.children];
  const tlacitkaTecek = karty.map((_, i) => {
    const b = el("button", "ch-pas-tecka");
    b.type = "button";
    b.setAttribute("aria-label", `${popis} ${i + 1}`);
    b.addEventListener("click", () => pas.scrollTo({ left: x(karty[i]), behavior: "smooth" }));
    tecky.append(b);
    return b;
  });
  const sipka = (smer, text) => {
    const b = el("button", `ch-pas-sipka ch-pas-sipka--${smer}`);
    b.type = "button";
    b.setAttribute("aria-label", text);
    b.addEventListener("click", () => pas.scrollBy({ left: (smer === "vpred" ? 1 : -1) * (karty[0].offsetWidth + 16), behavior: "smooth" }));
    return b;
  };
  const sipky = el("div", "ch-pas-sipky");
  sipky.append(sipka("zpet", "Předchozí"), sipka("vpred", "Další"));
  ovl.append(tecky, sipky);
  const obnov = () => {
    ovl.hidden = pas.scrollWidth <= pas.clientWidth + 1;
    const start = pas.scrollLeft;
    let aktivni = 0;
    karty.forEach((k, i) => {
      if (Math.abs(x(k) - start) < Math.abs(x(karty[aktivni]) - start)) aktivni = i;
    });
    tlacitkaTecek.forEach((b, i) => b.setAttribute("aria-current", String(i === aktivni)));
  };
  pas.addEventListener("scroll", () => requestAnimationFrame(obnov), { passive: true });
  new ResizeObserver(obnov).observe(pas);
  return ovl;
}

async function recenze() {
  const obsah = document.querySelector("main#content");
  if (!obsah || document.querySelector(".ch-uvod-recenze")) return;
  let doc;
  try {
    const res = await fetch(RECENZE_URL, { credentials: "same-origin" });
    if (!res.ok) return;
    doc = new DOMParser().parseFromString(await res.text(), "text/html");
  } catch {
    return;
  }
  const pas = el("ul", "ch-recenze");
  for (const h of doc.querySelectorAll("article.pageArticleDetail h2")) {
    const jmeno = ocisti(h.textContent);
    const odstavce = [];
    for (let n = h.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) odstavce.push(ocisti(n.textContent));
    const hodnoceni = odstavce.map((t) => t.match(/^(\d)(?:[,.]\d)?\s*\/\s*5$/)).find(Boolean);
    const text = odstavce.filter((t) => t && !/^(\d)(?:[,.]\d)?\s*\/\s*5$/.test(t)).join(" ");
    if (!jmeno || !text) continue;
    const li = el("li", "ch-recenze__karta");
    li.append(el("p", "ch-recenze__text", text), el("p", "ch-recenze__jmeno", jmeno));
    if (hodnoceni) {
      const n = Math.min(5, Number(hodnoceni[1]));
      const r = el("p", "ch-recenze__hodnoceni", `${n}/5`);
      const zrnka = el("span", "ch-recenze__zrnka");
      zrnka.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 5; i++) zrnka.append(el("span", i < n ? "ch-zrnko" : "ch-zrnko ch-zrnko--prazdne"));
      r.append(zrnka);
      li.append(r);
    }
    pas.append(li);
  }
  if (!pas.childElementCount) return;
  const s = sekce("ch-uvod-recenze", "Co o nás říkají", null, pas);
  s.append(ovladaniPasu(pas, "Recenze"));
  obsah.append(s);
}

function instagram() {
  const widget = document.querySelector(".sidebar .box-instagram .instagram-widget");
  const obsah = document.querySelector("main#content");
  if (!widget || !obsah || document.querySelector(".ch-uvod-instagram")) return;
  const fotky = [...widget.querySelectorAll(":scope > a[href]")].filter((a) => a.querySelector("img"));
  if (!fotky.length) return;
  const profil = widget.querySelector(".instagram-follow-btn a")?.href ?? "https://www.instagram.com/";
  const pas = el("ul", "ch-instagram__fotky");
  for (const a of fotky.slice(0, 8)) {
    const img = a.querySelector("img");
    const li = el("li", "");
    const odkaz = el("a", "");
    odkaz.href = a.href;
    odkaz.target = "_blank";
    odkaz.rel = "noopener";
    const foto = el("img", "");
    foto.src = img.dataset.thumbnailMedium || img.src;
    foto.alt = img.alt || "Příspěvek na Instagramu";
    foto.loading = "lazy";
    foto.decoding = "async";
    foto.width = 320;
    foto.height = 320;
    odkaz.append(foto);
    li.append(odkaz);
    pas.append(li);
  }
  obsah.append(sekce("ch-uvod-instagram", "Sleduj nás na Instagramu", { text: "Dej nám follow", href: profil, externi: true }, pas));
}

/** O nás (Úvodní text): s fotkou → text do jednoho bloku, ať jde vedle fotky vycentrovat na výšku. */
function oNas() {
  const obal = document.querySelector(".welcome > div");
  const foto = obal?.querySelector("img");
  if (!foto || obal.querySelector(".ch-onas__text")) return;
  const blokFotky = [...obal.children].find((c) => c === foto || c.contains(foto));
  const text = el("div", "ch-onas__text");
  text.append(...[...obal.children].filter((c) => c !== blokFotky));
  obal.append(text);
  obal.classList.add("ch-onas");
}

// ilustrace úvodu nahrané v Shoptetu (Soubory; zdroj assets/ilustrace/hp, vyříznuté z Figmy i s nápisy a zrnky)
// → --ilu-<název> pro uvod.css; d = dekorace desktop, m = mobil
const ILUSTRACE = ["hp-espresso", "hp-filtr", "hp-automat", "hp-predplatne", "hp-velkoobchod",
  "hp-d-mlynek", "hp-d-moka", "hp-d-salek", "hp-d-kavovar", "hp-m-nahore", "hp-m-stred",
  "hp-brouk", "hp-d-onas-zrnka", "hp-m-onas-zrnka", "hp-d-blog", "hp-m-blog-zrnka",
  "hp-d-recenze-zrnka", "hp-m-recenze-zrnka", "hp-d-ig-zrnka", "hp-m-ig-zrnka"];
function ilustrace() {
  const koren = document.documentElement.style;
  for (const n of ILUSTRACE) koren.setProperty(`--ilu-${n}`, `url("${location.origin}/user/documents/upload/${n}.svg")`);
}

export function initUvod() {
  if (!document.body.classList.contains("type-index")) return;
  ilustrace();
  skupinyProduktu();
  oNas();
  blog();
  instagram();
  recenze();
}
