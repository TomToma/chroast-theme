/**
 * Detail produktu – část 1: nákupní část podle Figmy (Detail, 17. 12.).
 *   Vpravo od fotky: štítek země, údaje Příprava / Chuť / Zpracování, perex, výběr gramáže s cenou za kg,
 *   cena a Do košíku, tři řádky „Pražíme… / Expedujeme… / Doprava zdarma“.
 * Nákup používá stejný kód jako karta (karta.js → nakupDetailu): ceny z variants.json, v jiné měně nebo ceníku
 * od Shoptetu, po přidání „− počet +“. Nativní formulář Shoptetu (výběr varianty, množství, tlačítko) jen skryjeme.
 * Jen u káv z variants.json; ostatní produkty zůstávají s nativním formulářem.
 * Část 3 / krok 1: kapitoly dlouhého popisu (H2 → sekce + kotvy pod nákupem), fotky, video, tlačítko, cupping skóre;
 *   struktura viz docs/internal/detail-popis-struktura.md. Záložky Popis/Podobné a nadpis Shoptetu pryč.
 * Část 3 / krok 2: společné texty ze skryté stránky /detail-spolecne-texty/ (H2 = klíč) do kapitoly Zpracování
 *   podle parametru Zpracování a kategorie; vlastní H3 produktu se stejným názvem má přednost.
 * Část 3 / krok 3: Časté dotazy jako rozbalovací otázky (sdílené s FAQ kategorie), nadpis souvisejících „K tomu si přikup“.
 * Část 2: lišta s nákupem (Figma „Sticky“: po odscrollování pod hlavní tlačítko – desktop v levém sloupci pod fotkou,
 *   mobil přichycená dole) a galerie s tečkami a šipkami (Detail – galerie / merch).
 */
import { jednoduchyNakup, nactiData, nakupDetailu, popisChuti } from "./karta.js";
import { rozbalovaciOtazky } from "./vypis.js";

const PRIPRAVA = { espresso: "Espresso", filtr: "Filtr", kancelar: "Do automatu" };
const CHUT = { "Sladké": "Sladká", "Ovocné": "Ovocná", "Exotické": "Exotická" };

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
};

/** Perex z krátkého popisu (prozatímní – dnes je v něm i řádek tónů, údaje „Název: hodnota“ a text o pražení).
 *  Bere první blok, který není řádek tónů („A | B | C“) ani údaj „Něco: hodnota“. Builder pak krátký popis zjednoduší. */
function perex(kratky) {
  if (!kratky) return "";
  for (const b of kratky.querySelectorAll("p, h1, h2, h3, h4, h5, h6, div")) {
    if (b.querySelector("p, h1, h2, h3, h4, h5, h6, div")) continue;
    const t = b.textContent.replace(/\s+/g, " ").trim();
    if (!t || t.includes("|") || /^[^:]{2,30}:/.test(t) || /upražíme|expedujeme/i.test(t)) continue;
    // perex psaný VERZÁLKAMI → věta
    return t === t.toLocaleUpperCase("cs") ? t.charAt(0) + t.slice(1).toLocaleLowerCase("cs") : t;
  }
  return "";
}

function udaje(produkt) {
  const dl = el("dl", "ch-detail-udaje");
  const radek = (nazev, hodnota) => {
    if (!hodnota) return;
    const r = el("div", "");
    r.append(el("dt", "", nazev), el("dd", "", hodnota));
    dl.append(r);
  };
  radek("Příprava", PRIPRAVA[produkt.priprava]);
  const chut = produkt.chut?.map((c) => CHUT[c] ?? c).join(", ");
  const tony = (produkt.tony ?? []).join(", ");
  radek("Chuť", chut && tony ? `${chut} – ${tony}` : chut || tony || popisChuti(produkt));
  radek("Zpracování", produkt.zpracovani);
  return dl.childElementCount ? dl : null;
}

/** Výhody pod nákupem (Figma: USP pod tlačítkem) = bannery Konkurenční výhody s umístěním Stránka produktu (texty a ikony v adminu).
 *  Shoptet je vypíše do .p-detail – do té doby skryté v CSS; jen u kávy (merch je v návrhu nemá). */
function vyhody(za) {
  const b = document.querySelector(".p-detail > .benefitBanner");
  if (b) za.after(b);
}

const ocisti = (t) => t.replace(/[\s\u00a0]+/g, " ").trim();
const slug = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// popisky kotev pro známé kapitoly (jiné H2 mají kotvu se svým názvem)
const KOTVY = { "chuť a příprava": "Chuť a příprava", "zpracování": "Zpracování", "původ": "Původ", "časté dotazy": "FAQ" };

/** Odkaz na YouTube / Vimeo → { typ, id }. */
function videoZOdkazu(href) {
  const yt = href.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]+)/);
  if (yt) return { typ: "youtube", id: yt[1] };
  const vi = href.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return vi ? { typ: "vimeo", id: vi[1] } : null;
}

/** Náhled videa (Figma: fotka, ▶, název a délka). Přehrávač se načte až po kliknutí – žádné cookies ani skripty předem. */
function videoKarta({ typ, id }, popisek) {
  const [, nazev = popisek, delka = ""] = popisek.match(/^(.*?)\s*\((\d{1,2}:\d{2})\)\s*$/) ?? [];
  const b = el("button", "ch-video");
  b.type = "button";
  b.setAttribute("aria-label", `Přehrát video: ${nazev}`);
  if (typ === "youtube") {
    const img = el("img", "ch-video__nahled");
    img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove());
    b.append(img);
  }
  const info = el("span", "ch-video__info");
  info.append(el("span", "ch-video__nazev", nazev));
  if (delka) info.append(el("span", "ch-video__delka", delka));
  b.append(info);
  b.addEventListener("click", () => {
    const f = el("iframe", "ch-video__prehravac");
    f.src = typ === "youtube" ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0` : `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1`;
    f.title = nazev;
    f.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    f.allowFullscreen = true;
    const obal = el("div", "ch-video");
    obal.append(f);
    b.replaceWith(obal);
    f.focus();
  });
  return b;
}

/** Dlouhý popis: bloky podle struktury (fotka, video, tlačítko, cupping) a kapitoly H2 s kotvami. */
function kapitoly() {
  const popis = document.querySelector(".p-detail #description .basic-description");
  if (!popis || popis.dataset.chKapitoly) return;
  popis.dataset.chKapitoly = "1";
  const obal = popis.closest(".p-detail-tabs-wrapper");
  obal?.classList.add("ch-popis");
  // nadpis Shoptetu „Detailní popis produktu“ (popis má vlastní kapitoly)
  const prvni = popis.firstElementChild;
  if (prvni?.tagName === "H3" && /detailní popis/i.test(prvni.textContent)) prvni.hidden = true;

  for (const p of [...popis.querySelectorAll(":scope > p")]) {
    const t = ocisti(p.textContent);
    if (!t && p.querySelector("img")) {
      p.classList.add("ch-popis-foto");
      continue;
    }
    const cupping = t.match(/^Cupping\s+s[kc][oó]re\s*:?\s*(\d+(?:[.,]\d+)?\+?)$/i);
    if (cupping) {
      p.className = "ch-cupping";
      p.replaceChildren(el("span", "ch-cupping__popis", "Cupping skóre"), el("span", "ch-cupping__hodnota", cupping[1]));
      continue;
    }
    const odkazy = p.querySelectorAll("a");
    if (t && odkazy.length === 1 && ocisti(odkazy[0].textContent) === t) {
      const video = videoZOdkazu(odkazy[0].href);
      if (video) p.replaceWith(videoKarta(video, t));
      else {
        p.classList.add("ch-popis-tlacitko");
        odkazy[0].classList.add("ch-tlacitko-obrys");
      }
    }
  }

  // H2 → <section> s kotvou; obsah před prvním H2 zůstane jako úvod
  const nadpisy = [...popis.children].filter((e) => e.tagName === "H2");
  if (!nadpisy.length) return;
  const nav = el("nav", "ch-kotvy");
  nav.setAttribute("aria-label", "Obsah popisu");
  const ul = el("ul");
  const pouzite = new Set();
  for (const h of nadpisy) {
    const nazev = ocisti(h.textContent);
    if (h.childElementCount === 0) h.textContent = nazev; // &nbsp; z editoru pryč
    let id = slug(nazev) || "kapitola";
    while (pouzite.has(id) || document.getElementById(id)) id += "-2";
    pouzite.add(id);
    const sekce = el("section", "ch-kapitola");
    // id (cíl kotvy) až po vložení společných textů – viz zverejniKotvy()
    sekce.dataset.chId = id;
    h.id = `${id}-nadpis`;
    sekce.setAttribute("aria-labelledby", h.id);
    h.before(sekce);
    sekce.append(h);
    let n;
    while ((n = sekce.nextSibling) && !(n.nodeType === 1 && n.tagName === "H2")) sekce.append(n);
    const li = el("li");
    const a = el("a", "", KOTVY[nazev.toLowerCase()] ?? nazev);
    a.href = `#${id}`;
    li.append(a);
    ul.append(li);
  }
  nav.append(ul);
  obal?.prepend(nav);

  // Časté dotazy: H3 otázka + odpověď → rozbalovací (Figma: řádky se šipkou, všechny zavřené)
  const faq = popis.querySelector('.ch-kapitola[data-ch-id="caste-dotazy"]');
  if (faq) {
    faq.classList.add("ch-kapitola--faq");
    rozbalovaciOtazky([...faq.querySelectorAll(":scope > h3")]);
  }
}

const SPOLECNE_URL = "/detail-spolecne-texty/";
const SPOLECNE_CACHE = "ch-spolecne-texty-v1";

/** Bloky společných textů: klíč (text H2, malými) → HTML bloku (H3 + text). „Text doplnit.“ = prázdný blok. Cache na 1 h v sessionStorage. */
async function nactiSpolecne() {
  try {
    const c = JSON.parse(sessionStorage.getItem(SPOLECNE_CACHE) ?? "null");
    if (c && Date.now() - c.cas < 36e5) return c.bloky;
  } catch {
    /* bez cache */
  }
  const res = await fetch(SPOLECNE_URL, { credentials: "same-origin" });
  if (!res.ok) return null;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const nadpisy = [...doc.querySelectorAll("article.pageArticleDetail h2")];
  const bloky = {};
  for (const h of nadpisy) {
    const obal = document.createElement("div");
    let n = h.nextSibling;
    while (n && !(n.nodeType === 1 && n.tagName === "H2")) {
      obal.append(n.cloneNode(true));
      n = n.nextSibling;
    }
    const text = ocisti(obal.textContent);
    if (text && !/^text doplnit\.?$/i.test(text.replace(ocisti(obal.querySelector("h3")?.textContent ?? ""), "").trim())) {
      bloky[ocisti(h.textContent).toLowerCase()] = obal.innerHTML;
    }
  }
  try {
    sessionStorage.setItem(SPOLECNE_CACHE, JSON.stringify({ cas: Date.now(), bloky }));
  } catch {
    /* plné úložiště – nevadí */
  }
  return bloky;
}

/** Hodnota z tabulky doplňkových parametrů Shoptetu (aktuální stav produktu), např. „Podle zpracování“ → ["Promyté"]. */
function parametrZeStranky(nazev) {
  for (const tr of document.querySelectorAll(".p-detail .extended-description tr")) {
    const th = ocisti(tr.querySelector("th")?.textContent ?? "").replace(/:$/, "");
    if (th.toLowerCase() === nazev.toLowerCase()) return ocisti(tr.querySelector("td")?.textContent ?? "").split(/\s*,\s*/).filter(Boolean);
  }
  return [];
}

/** Do kapitoly Zpracování vloží společné bloky: zpracování (podle parametru), Jak kafe pražíme?, pražení (filtr/espresso), Kontrola kvality. */
/**
 * Kapitoly dostanou id až po vložení společných textů: při příchodu odkazem (…/#puvod) by prohlížeč skočil na cíl dřív,
 * vložený obsah by ho odsunul a skok by se započítal jako posun (CLS). Takhle se skočí jednou, na hotovou stránku.
 */
function zverejniKotvy() {
  for (const s of document.querySelectorAll(".ch-kapitola[data-ch-id]")) {
    s.id = s.dataset.chId;
    delete s.dataset.chId;
  }
  // příchod odkazem na kapitolu: skočit až na hotové rozvržení (o dva snímky později), ne ve stejném snímku jako vložení
  const cil = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!cil || !cil.classList.contains("ch-kapitola") || scrollY !== 0) return;
  // fotky v popisu nemají rozměry → skočit až po načtení fotek nad cílem a v cílové kapitole (jinak po skoku
  // odsunou obsah na obrazovce), nejvýš 1,5 s
  const fotky = [...document.querySelectorAll(".ch-kapitola img")].filter(
    (img) => (cil.contains(img) || cil.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_PRECEDING) && !img.complete,
  );
  for (const img of fotky) img.loading = "eager";
  const nacteno = Promise.all(fotky.map((img) => new Promise((hotovo) => {
    img.addEventListener("load", hotovo, { once: true });
    img.addEventListener("error", hotovo, { once: true });
  })));
  Promise.race([nacteno, new Promise((hotovo) => setTimeout(hotovo, 1500))]).then(() => {
    if (scrollY !== 0) return; // uživatel mezitím scrolloval sám
    requestAnimationFrame(() => requestAnimationFrame(() => cil.scrollIntoView({ behavior: "instant" })));
  });
}

/**
 * Vloží uzly do kapitoly tak, aby obsah na obrazovce neposkočil: když se vkládá nad tím, co je vidět,
 * posune se scroll o výšku vloženého ve stejném snímku (jako scroll anchoring prohlížeče).
 */
function vlozBezPosunu(sekce, vloz) {
  const kotva = sekce.nextElementSibling;
  const pred = kotva && sekce.getBoundingClientRect().top < 0 && kotva.getBoundingClientRect().top < innerHeight ? kotva.getBoundingClientRect().top : null;
  vloz();
  if (pred !== null) scrollBy({ top: kotva.getBoundingClientRect().top - pred, behavior: "instant" });
}

// Vhodná příprava podle kategorie (Figma: ilustrace + popisek). Ilustrace z nevydaného návrhu nejsou ve veřejném repu →
// nahrané v Shoptetu (Soubory, /user/documents/upload/ilu-*.svg; zdroj assets/ilustrace). Chybí-li, zůstane jen popisek.
const ILUSTRACE = "/user/documents/upload/ilu-";
const PRIPRAVY = { espresso: ["paka", "automat", "moka"], filtr: ["filtr"], kancelar: ["automat", "paka"] };
const NAZEV_PRIPRAVY = { paka: "Pákový kávovar", automat: "Automat", moka: "Moka konvička", filtr: "Filtr" };

/** Začátek kapitoly Chuť a příprava: Chuťový profil (parametr) a Vhodná příprava (kategorie). Vlastní H3 produktu má přednost. */
function chutAPriprava(produkt) {
  const sekce = document.querySelector('.ch-kapitola[data-ch-id="chut-a-priprava"], .ch-kapitola#chut-a-priprava');
  if (!sekce || sekce.dataset.chPriprava) return;
  sekce.dataset.chPriprava = "1";
  const ma = (nazev) => [...sekce.querySelectorAll(":scope > h3")].some((h) => ocisti(h.textContent).toLowerCase() === nazev);
  const uzly = [];
  if (produkt.chutovyProfil?.length && !ma("chuťový profil")) {
    const ul = el("ul", "ch-profil");
    for (const v of produkt.chutovyProfil) ul.append(el("li", "", v));
    uzly.push(el("h3", "", "Chuťový profil"), ul);
  }
  const pripravy = PRIPRAVY[produkt.priprava];
  if (pripravy && !ma("vhodná příprava")) {
    const ul = el("ul", "ch-vhodna-priprava");
    for (const k of pripravy) {
      const li = el("li");
      const img = el("img");
      img.src = `${ILUSTRACE}${k}.svg`;
      img.alt = "";
      img.addEventListener("error", () => img.remove());
      img.loading = "lazy";
      img.width = 80;
      img.height = 80;
      li.append(img, el("span", "", NAZEV_PRIPRAVY[k]));
      ul.append(li);
    }
    uzly.push(el("h3", "", "Vhodná příprava"), ul);
  }
  if (uzly.length) vlozBezPosunu(sekce, () => sekce.querySelector(":scope > h2").after(...uzly));
}

async function vlozSpolecneTexty() {
  const sekce = document.querySelector('.ch-kapitola[data-ch-id="zpracovani"]');
  if (!sekce?.classList.contains("ch-kapitola") || sekce.dataset.chSpolecne) return;
  sekce.dataset.chSpolecne = "1";
  const bloky = await nactiSpolecne().catch(() => null);
  if (!bloky) return;
  const kategorie = parametrZeStranky("Kategorie").join(" ");
  const zpracovani = parametrZeStranky("Podle zpracování").map((v) => v.toLowerCase());
  const klice = [
    ...zpracovani,
    "jak kafe pražíme?",
    /filtr/i.test(kategorie) ? "pražení – filtr" : "pražení – espresso",
    "kontrola kvality",
  ];
  const vlastniH3 = (nazev) => [...sekce.querySelectorAll(":scope > h3")].find((h) => ocisti(h.textContent).toLowerCase() === nazev);
  const h3Bloku = (klic) => {
    const t = document.createElement("template");
    t.innerHTML = bloky[klic] ?? "";
    return ocisti(t.content.querySelector("h3")?.textContent ?? "").toLowerCase();
  };
  // názvy H3, podle kterých se pozná vlastní blok produktu; pražení = jedna skupina (Light roast i Espresso roast)
  const nazvy = (klic) =>
    (klic.startsWith("pražení") ? [h3Bloku("pražení – filtr"), h3Bloku("pražení – espresso"), "light roast", "espresso roast"] : [h3Bloku(klic)]).filter(Boolean);
  // vlastní text o zpracování = první vlastní H3 kapitoly, který není pražení/kontrola (i s neobvyklým názvem:
  // „Natural (suché) a washed (promyté)“, „Anaerobic Honey“, „CO2 decaf“…) → společné texty zpracování se nevkládají
  const ostatniNazvy = klice.filter((k) => !zpracovani.includes(k)).flatMap(nazvy);
  const prvniVlastni = sekce.querySelector(":scope > h3");
  const vlastniZpracovani = prvniVlastni && !ostatniNazvy.includes(ocisti(prvniVlastni.textContent).toLowerCase());
  vlozBezPosunu(sekce, () => klice.forEach((klic, i) => {
    if (!bloky[klic] || nazvy(klic).some((n) => vlastniH3(n))) return; // bez společného textu / produkt má vlastní
    if (vlastniZpracovani && zpracovani.includes(klic)) return;
    const sablona = document.createElement("template");
    sablona.innerHTML = bloky[klic];
    const uzly = [...sablona.content.childNodes].filter((n) => n.nodeType === 1);
    uzly.forEach((u) => u.classList.add("ch-spolecny"));
    // před první vlastní blok, který patří za tento; jinak na konec kapitoly (před cupping skóre)
    const dalsi = klice.slice(i + 1).flatMap(nazvy).map(vlastniH3).find(Boolean);
    const cupping = sekce.querySelector(":scope > .ch-cupping");
    if (dalsi) dalsi.before(...uzly);
    else if (cupping) cupping.before(...uzly);
    else sekce.append(...uzly);
  }));
}

/** Pseudo-karta pro nakupDetailu: kód karty očekává .p-in > .p-in-in, .p-tools a a.name. */
function pseudoKarta(trida) {
  const koren = el("div", trida);
  const pIn = el("div", "p-in");
  pIn.append(el("div", "p-in-in"));
  const odkaz = el("a", "name");
  odkaz.href = location.href;
  odkaz.hidden = true;
  koren.append(pIn, el("div", "p-tools"), odkaz);
  return koren;
}

/** Galerie: tečky + šipky + přejetí prstem. Fotku mění Shoptet (klik na jeho skrytý náhled) → zvětšení i výměna zůstávají jeho. */
let ukazVGalerii = null; // (index náhledu) → přepne fotku galerie; nastaví galerie()

/** Náhled galerie podle názvu souboru fotky z variants.json („887-5_ksiltovka….png?…“) → { index, src } */
function nahledFotky(soubor) {
  const nazev = (soubor ?? "").split("?")[0];
  if (!nazev) return null;
  const nahledy = [...document.querySelectorAll(".p-detail .p-thumbnails a.p-thumbnail")];
  const index = nahledy.findIndex((a) => (a.getAttribute("href") ?? "").includes(nazev));
  if (index < 0) return null;
  const img = nahledy[index].querySelector("img");
  return { index, src: img?.getAttribute("data-src") || img?.getAttribute("src") || nahledy[index].getAttribute("href") };
}

function galerie() {
  const obal = document.querySelector(".p-detail .p-image-wrapper");
  const nahledy = [...(obal?.querySelectorAll(".p-thumbnails a.p-thumbnail") ?? [])];
  if (!obal || nahledy.length < 2 || obal.querySelector(".ch-galerie")) return;
  let aktivni = Math.max(0, nahledy.findIndex((a) => a.classList.contains("highlighted")));
  const ovladani = el("div", "ch-galerie");
  const tlacitko = (trida, popis) => {
    const b = el("button", trida);
    b.type = "button";
    b.setAttribute("aria-label", popis);
    return b;
  };
  const zpet = tlacitko("ch-galerie__zpet", "Předchozí fotka");
  const dal = tlacitko("ch-galerie__dal", "Další fotka");
  const tecky = el("div", "ch-galerie__tecky");
  const body = nahledy.map((_, i) => {
    const b = tlacitko("ch-galerie__tecka", `Fotka ${i + 1} z ${nahledy.length}`);
    b.addEventListener("click", () => ukaz(i));
    tecky.append(b);
    return b;
  });
  function ukaz(i, kliknout = true) {
    const novy = (i + nahledy.length) % nahledy.length;
    // klik na náhled = výměna fotky Shoptetem; na už zvolený náhled Shoptet otevře zvětšení → neklikat
    if (kliknout && novy !== aktivni) nahledy[novy].click();
    aktivni = novy;
    body.forEach((b, j) => (j === aktivni ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  }
  zpet.addEventListener("click", () => ukaz(aktivni - 1));
  dal.addEventListener("click", () => ukaz(aktivni + 1));
  ovladani.append(zpet, tecky, dal);
  obal.append(ovladani);
  obal.classList.add("ch-galerie-on");
  ukaz(aktivni, false);
  ukazVGalerii = (i) => ukaz(i);
  // přejetí prstem po fotce
  const foto = obal.querySelector(".p-image");
  let x0 = null;
  foto?.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  foto?.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) ukaz(aktivni + (dx < 0 ? 1 : -1));
  }, { passive: true });
}

/** Lišta s nákupem: stejný nákup jako hlavní (vlastní pseudo-karta), gramáž se s hlavní synchronizuje. */
function lista(produkt, hlavni, cenyNesedi, postav = (k) => nakupDetailu(k, produkt, cenyNesedi), plnyNazev = false) {
  const p = document.querySelector(".p-detail");
  if (!p || p.querySelector(".ch-detail-lista")) return;
  const koren = pseudoKarta("ch-detail-lista");
  koren.setAttribute("aria-label", "Rychlý nákup");
  koren.setAttribute("role", "region");
  const nahled = document.querySelector(".p-thumbnails a.p-thumbnail img, .p-image img");
  if (nahled) {
    const img = el("img", "ch-detail-lista__foto");
    img.src = nahled.getAttribute("data-src") || nahled.src;
    img.alt = "";
    img.width = img.height = 72;
    img.loading = "lazy";
    koren.prepend(img);
  }
  const h1 = document.querySelector(".p-detail-inner-header h1")?.textContent ?? produkt?.nazev ?? "";
  const nazev = (plnyNazev ? h1 : h1.split(" - ")[0]).trim(); // káva: „APPLE PIE - Colombia Espresso“ → „APPLE PIE“
  koren.prepend(el("p", "ch-detail-lista__nazev", nazev));
  // obal v oblasti „lista“ (vedle popisu): sticky lišta se drží jen v něm → nesjede pod popis k souvisejícím produktům
  const obal = el("div", "ch-detail-lista-obal");
  obal.append(koren);
  p.append(obal);
  postav(koren);

  // synchronizace volby (gramáž, barva – dlaždice i select) oběma směry
  const nastav = (k, hodnota) => {
    const r = k.querySelector(`:is(.ch-gramaz, .ch-barvy) input[value="${hodnota}"]`);
    if (r && !r.checked) {
      r.checked = true;
      r.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const sel = k.querySelector(".ch-volba-barvy select");
    if (sel && sel.value !== hodnota && [...sel.options].some((o) => o.value === hodnota)) {
      sel.value = hodnota;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  const prenes = (z, na) => z.addEventListener("change", (e) => e.target.value && nastav(na, e.target.value));
  prenes(hlavni, koren);
  prenes(koren, hlavni);
  const zvolena = hlavni.querySelector(":is(.ch-gramaz, .ch-barvy) input:checked");
  if (zvolena) nastav(koren, zvolena.value);

  // zobrazit, až hlavní tlačítko odjede nahoru z okna
  const tools = hlavni.querySelector(".p-tools");
  if (!tools || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(([z]) => {
    document.body.classList.toggle("ch-lista-videt", !z.isIntersecting && z.boundingClientRect.top < 0);
  }).observe(tools);
}

/** Ceny variant, jak je Shoptet vypsal do stránky (pro tohoto zákazníka, v jeho měně): priceId → { cislo, text }. */
function cenyZeStranky() {
  const out = new Map();
  const html = document.documentElement.innerHTML;
  for (const m of html.matchAll(/"id":(\d+),"code":"(?:[^"\\]|\\.)*","price":"((?:[^"\\]|\\.)+)"[^{}]*?"priceUnformatted":([\d.]+)/g)) {
    let text = m[2];
    try {
      text = JSON.parse(`"${m[2]}"`);
    } catch {
      /* necháme */
    }
    out.set(Number(m[1]), { cislo: Number(m[3]), text: text.replace(/\s+/g, " ").trim() });
  }
  return out;
}

/**
 * Hlavička detailu z krátkého popisu (produkty mimo kávu – Figma Detail pro merch): tučný první řádek → podtitul,
 * „Klíč: hodnota“ → řádky údajů (MATERIÁL …), ostatní text → perex. preskocit = klíče, které se nevypíšou (Barvy – jsou dlaždice).
 */
function hlavaZKratkeho(info, preskocit = null) {
  const hlava = el("div", "ch-detail-hlava");
  const kratky = info.querySelector(".p-short-description");
  if (!kratky) return hlava;
  const dl = el("dl", "ch-detail-udaje");
  const BLOK = "p, h1, h2, h3, h4, h5, h6, li";
  for (const b of kratky.querySelectorAll(BLOK)) {
    if (b.querySelector(BLOK)) continue;
    const t = ocisti(b.textContent);
    if (!t) continue;
    const m = t.match(/^([^:]{2,30}):\s*(.+)$/);
    if (m) {
      if (preskocit?.test(m[1])) continue;
      const r = el("div", "");
      r.append(el("dt", "", m[1]), el("dd", "", m[2]));
      dl.append(r);
      continue;
    }
    const tucne = b.querySelector("strong, b");
    const jeTucny = /^H[1-4]$/.test(b.tagName) || (tucne && ocisti(tucne.textContent) === t);
    if (jeTucny && !hlava.childElementCount) hlava.append(el("p", "ch-detail-podtitul", t));
    else hlava.append(el("p", "ch-detail-perex", t === t.toLocaleUpperCase("cs") ? t.charAt(0) + t.slice(1).toLocaleLowerCase("cs") : t));
  }
  if (dl.childElementCount) hlava.append(dl);
  return hlava;
}

/**
 * Množstevní slevy (Shoptet: Více za méně – nastavené jen pro některé skupiny zákazníků, např. velkoobchod).
 * Shoptet tabulku vypíše skrytou (.quantity-discounts, ukazuje ji jeho výběr varianty, který nahrazujeme) – tady z ní
 * vezmeme úrovně (data-amount, data-price-ratio) a ceny dopočítáme z ceny vybrané gramáže v našem nákupním boxu.
 * Zvýrazněný řádek = úroveň podle počtu kusů v košíku (bez košíku 1 ks). Vzhled podle Figmy (mobilní detail – Množstevní sleva):
 * rozsah │ štítek „Sleva 5 %“ │ cena Kč/ks tučně, pod ní Kč/kg (jen káva – gramy vybrané varianty: gramyZvolene()).
 */
function mnozstevniSlevy(koren, gramyZvolene = () => 0) {
  const urovne = [...document.querySelectorAll(".p-detail .quantity-discounts .js-quantity-discounts__item")]
    .map((e) => ({ od: Number(e.dataset.amount), pomer: Number(e.dataset.priceRatio) }))
    .filter((u) => u.od > 0 && u.pomer > 0)
    .sort((a, b) => a.od - b.od);
  const nakup = koren.querySelector(".ch-nakup");
  if (urovne.length < 2 || !nakup) return;
  const box = el("div", "ch-mnozstevni");
  box.append(el("p", "ch-mnozstevni__nadpis", "Množstevní sleva"));
  const tabulka = el("table", "ch-mnozstevni__tabulka");
  const telo = el("tbody", "");
  const radky = urovne.map((u, i) => {
    const dalsi = urovne[i + 1];
    const tr = el("tr", "");
    const rozsah = dalsi ? (dalsi.od - 1 > u.od ? `${u.od}–${dalsi.od - 1} ks` : `${u.od} ks`) : `${u.od} a více ks`;
    const slevaTd = el("td", "ch-mnozstevni__sleva");
    if (u.pomer < 1) slevaTd.append(el("span", "ch-mnozstevni__stitek", `Sleva ${Math.round((1 - u.pomer) * 100)} %`));
    const cenaTd = el("td", "ch-mnozstevni__cena");
    const cena = el("strong", "");
    const kg = el("span", "ch-mnozstevni__kg");
    cenaTd.append(cena, kg);
    tr.append(el("th", "", rozsah), slevaTd, cenaTd);
    telo.append(tr);
    return { u, tr, cena, kg };
  });
  tabulka.append(telo);
  box.append(tabulka);
  (koren.querySelector(".p-tools") ?? koren).before(box); // Figma: mezi gramáží a cenou
  koren.classList.add("ch-ma-mnozstevni");

  function prepocitej() {
    const text = ocisti(nakup.querySelector(".ch-nakup__castka, .ch-nakup__cena > span:last-child")?.textContent ?? "");
    const m = text.match(/\d(?:[\d\s\u00a0.]*\d)?(?:,\d+)?/);
    const zaklad = m ? Number(m[0].replace(/[\s\u00a0.]/g, "").replace(",", ".")) : 0;
    if (!zaklad) return; // cenu v režimu Shoptet (jiný ceník) karta doplní později – tabulka už stojí, ceny se jen dopíšou (bez posunu)
    const vzdyHalere = /,\d{2}\b/.test(text); // €12,70 → vždy 2 místa; Kč jako Shoptet: 189 Kč, ale 199,50 Kč
    const ks = nakup.querySelector(".ch-pocet:not([hidden]) output")?.textContent;
    const pocet = Number(ks) || 1;
    const aktivni = radky.filter((r) => r.u.od <= pocet).at(-1);
    const g = gramyZvolene();
    const format = (c, des) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: des, maximumFractionDigits: des }).format(c);
    for (const r of radky) {
      const c = Math.round(zaklad * r.u.pomer * 100) / 100;
      r.cena.textContent = `${text.replace(m[0], format(c, vzdyHalere || !Number.isInteger(c) ? 2 : 0))}/ks`;
      r.kg.textContent = g ? `${text.replace(m[0], format((c * 1000) / g, vzdyHalere ? 2 : 0))}/kg` : "";
      r.tr.classList.toggle("is-aktivni", r === aktivni);
    }
  }
  new MutationObserver(prepocitej).observe(nakup, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  prepocitej();
}

/**
 * Ceny variant ze stránky detailu – Shoptet je vypisuje pro přihlášeného zákazníka, ceník i měnu (shoptet.variantsSplit):
 * priceId → { cena, standard, mera }. mera = měrná cena Shoptetu („840 Kč/kg“, z .price-measure podle kombinace parametrů).
 * null, když data chybí (pak karta použije variants.json).
 */
function cenyDetailu(produkt) {
  const data = window.shoptet?.variantsSplit?.necessaryVariantData;
  if (!data) return null;
  const mapa = new Map();
  for (const [kombinace, v] of Object.entries(data)) {
    if (!v?.id || !v.price) continue;
    const mera = document.querySelector(`.p-detail .price-measure .parameter-dependent[class~="${CSS.escape(kombinace)}"]`);
    mapa.set(Number(v.id), {
      cena: ocisti(v.price),
      standard: ocisti(v.standardPrice ?? ""),
      mera: mera ? ocisti(mera.textContent).replace(/\s*\/\s*1\s*kg$/i, "/kg") : "",
    });
  }
  return produkt.varianty.every((v) => mapa.has(v.priceId)) ? mapa : null;
}

/** Merch a jiné produkty s variantami (poukaz): hlavička z krátkého popisu, barvy jako dlaždice / hodnoty jako gramáž. */
function detailSVariantami(info, produkt) {
  info.dataset.chDetail = "1";
  document.body.classList.add("ch-detail", "ch-detail--jine");
  const merch = produkt.typ === "merch";
  const hlava = hlavaZKratkeho(info, merch ? /^barvy?$/i : null);
  const koren = pseudoKarta("ch-detail-nakup");
  info.prepend(hlava, koren);
  const moznosti = merch
    ? {
        barvy: true,
        fotkaBarvy: (n) => nahledFotky(produkt.fotky?.[n])?.src,
        ukazFotku: (n) => {
          const nahled = nahledFotky(produkt.fotky?.[n]);
          if (nahled) ukazVGalerii?.(nahled.index);
        },
      }
    : {};
  nakupDetailu(koren, produkt, false, moznosti);
  mnozstevniSlevy(koren);
  lista(produkt, koren, false, (k) => nakupDetailu(k, produkt, false), true);
}

/** Produkt bez variant (příslušenství, mlýnky, filtry…): cena a priceId ze stránky (formulář Shoptetu). */
function detailJednoduchy(info) {
  const form = document.querySelector("#product-detail-form");
  const priceId = Number(form?.querySelector("input[name=priceId]")?.value);
  const ceny = [...info.querySelectorAll(".p-final-price-wrapper .price-final-holder")];
  const cenaText = ceny.length === 1 ? ocisti(ceny[0].textContent) : "";
  // varianty bez dat / bez tlačítka (vyprodáno) / bez ceny → nechat Shoptetu
  if (!priceId || !cenaText || form.querySelector("select, [name^=parameterValueId]") || !info.querySelector(".add-to-cart button")) return;
  info.dataset.chDetail = "1";
  document.body.classList.add("ch-detail", "ch-detail--jine");
  const nazev = ocisti(document.querySelector(".p-detail-inner-header h1")?.textContent ?? "");
  const koren = pseudoKarta("ch-detail-nakup");
  info.prepend(hlavaZKratkeho(info), koren);
  jednoduchyNakup(koren.querySelector(".p-tools"), { priceId, cenaText, nazev, form });
  mnozstevniSlevy(koren);
  lista(null, koren, false, (k) => jednoduchyNakup(k.querySelector(".p-tools"), { priceId, cenaText, nazev, form }), true);
}

async function vylepsiDetail() {
  const info = document.querySelector(".p-detail .p-info-wrapper");
  if (!info || info.dataset.chDetail) return;
  const data = await nactiData();
  const produkt = data?.get(location.pathname);
  if (produkt && ["merch", "varianty"].includes(produkt.typ) && produkt.varianty.length) return detailSVariantami(info, produkt);
  if (!produkt || produkt.typ !== "kava" || !produkt.varianty.length) return detailJednoduchy(info);
  info.dataset.chDetail = "1";
  document.body.classList.add("ch-detail");

  // horní část: země, údaje, perex (název H1 přesune CSS do pravého sloupce)
  const hlava = el("div", "ch-detail-hlava");
  const zeme = produkt.zeme?.[0];
  if (zeme) hlava.append(el("span", `ch-zeme ch-zeme--${zeme.kod}`, zeme.nazev));
  const dl = udaje(produkt);
  if (dl) hlava.append(dl);
  const text = perex(info.querySelector(".p-short-description"));
  if (text) hlava.append(el("p", "ch-detail-perex", text));

  // nákup: pseudo-karta pro nakupDetailu (struktura, kterou kód karty očekává)
  const koren = pseudoKarta("ch-detail-nakup");

  info.prepend(hlava, koren);
  vyhody(koren);
  // pojistka jako u karet: ceny z mikrodat stránky (vypsal Shoptet teď) musí sedět s variants.json
  const cenyNaStrance = new Map();
  for (const o of document.querySelectorAll('.p-detail [itemprop="offers"]')) {
    const kod = o.querySelector('[itemprop="sku"]')?.getAttribute("content");
    const cena = Number(o.querySelector('[itemprop="price"]')?.getAttribute("content"));
    if (kod && cena) cenyNaStrance.set(kod, cena);
  }
  const cenyNesedi = produkt.varianty.some((v) => cenyNaStrance.has(v.kod) && Math.abs(cenyNaStrance.get(v.kod) - v.cena) > 0.5);
  const ceny = cenyDetailu(produkt);
  const { rezimShoptet } = nakupDetailu(koren, produkt, cenyNesedi, ceny ? { ceny } : {});

  // cena za kg pod každou gramáží (Figma). Gramáž je v Shoptetu (Množství v balení) → variants.json.
  // Hlavní ceník v Kč: z variants.json; jiná měna / ceník: z ceny varianty, kterou Shoptet vypsal do stránky.
  const cenyText = rezimShoptet && !ceny ? cenyZeStranky() : null;
  const cislo = (n, des) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: des, maximumFractionDigits: des }).format(n);
  for (const input of koren.querySelectorAll(".ch-gramaz input")) {
    const v = produkt.varianty.find((x) => String(x.priceId) === input.value);
    if (!v?.gramy) continue;
    let text = "";
    if (ceny?.get(v.priceId)?.mera) text = ceny.get(v.priceId).mera; // měrná cena Shoptetu
    else if (!rezimShoptet && v.cenaZaKg) text = `${cislo(v.cenaZaKg, 0)} Kč/kg`;
    else if (cenyText?.has(v.priceId)) {
      const { cislo: c, text: t } = cenyText.get(v.priceId);
      const des = /,\d{2}\b/.test(t) ? 2 : 0; // „€12,70“ → 2 desetinná místa, „310 Kč“ → 0
      text = `${t.replace(/\d[\d\s\u00a0.,]*\d|\d/, cislo((c * 1000) / v.gramy, des))}/kg`;
    }
    if (text) input.parentElement.append(el("small", "ch-gramaz__kg", text));
  }
  mnozstevniSlevy(koren, () => produkt.varianty.find((v) => String(v.priceId) === koren.querySelector(".ch-gramaz input:checked")?.value)?.gramy ?? 0);
  lista(produkt, koren, cenyNesedi, (k) => nakupDetailu(k, produkt, cenyNesedi, ceny ? { ceny } : {}));
  chutAPriprava(produkt);
}

export function initDetail() {
  if (!document.body.classList.contains("type-detail")) return;
  galerie();
  kapitoly();
  // nadpis souvisejících produktů (text Shoptetu „Související produkty“) – Figma: „K tomu si přikup“, jen na detailu
  const souvisejici = document.querySelector(".p-detail .products-related-header");
  if (souvisejici) souvisejici.textContent = "K tomu si přikup";
  // id kapitol (cíle kotev) až po všem, co se do kapitol vkládá – viz zverejniKotvy()
  Promise.allSettled([vlozSpolecneTexty(), vylepsiDetail()]).then(zverejniKotvy);
}
