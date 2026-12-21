/**
 * Článek blogu (Figma Utility Pages → „Článek - blog“). Vzhled hlavičky a textu je jen v CSS (pages/obsah.css), tady:
 *  - adresy ilustrací (zrnka v hlavičce, hrnek u Z blogu) podle domény e-shopu – CSS je z jsDelivr, relativní url() by mířila tam
 *  - sekce „Z blogu“ pod článkem: 3 nejnovější články z výpisu rubriky (kromě právě čteného), stejný vzhled jako na HP
 */
const ILUSTRACE = ["blog-zrnka-l", "blog-zrnka-p", "hp-d-blog", "hp-m-blog-zrnka"];
const POCET = 3;

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

function ilustrace() {
  const koren = document.documentElement.style;
  for (const n of ILUSTRACE) koren.setProperty(`--ilu-${n}`, `url("${location.origin}/user/documents/upload/${n}.svg")`);
}

/** adresa rubriky: předposlední položka drobečkové navigace (Domů › Blog › článek), jinak /blog/ */
function adresaRubriky() {
  const odkazy = [...document.querySelectorAll(".breadcrumbs a[href]")];
  return odkazy.at(-1)?.getAttribute("href") || "/blog/";
}

async function zBlogu(clanek) {
  const rubrika = adresaRubriky();
  const odpoved = await fetch(rubrika, { credentials: "same-origin" });
  if (!odpoved.ok) return;
  const doc = new DOMParser().parseFromString(await odpoved.text(), "text/html");
  const tady = location.pathname;
  const polozky = [...doc.querySelectorAll(".news-wrapper .news-item")]
    .map((n) => ({ a: n.querySelector("a.title"), img: n.querySelector(".image img") }))
    .filter(({ a }) => a && new URL(a.href, location.origin).pathname !== tady)
    .slice(0, POCET);
  if (!polozky.length || document.querySelector(".ch-uvod-blog")) return;

  const obal = el("div", "homepage-blog-wrapper");
  for (const { a, img } of polozky) {
    const karta = el("div", "news-item");
    const odkaz = el("a");
    odkaz.href = a.getAttribute("href");
    if (img) {
      const foto = el("div", "image");
      const i = el("img");
      i.src = img.getAttribute("data-src") || img.getAttribute("src");   // výpis má od 2. článku lazy obrázky (data-src)
      i.alt = "";
      i.loading = "lazy";
      i.width = Number(img.getAttribute("width")) || 16;
      i.height = Number(img.getAttribute("height")) || 9;
      foto.append(i);
      odkaz.append(foto);
    }
    odkaz.append(el("span", "title", a.textContent.trim()));
    karta.append(odkaz);
    obal.append(karta);
  }
  const sekce = el("section", "ch-uvod-sekce ch-uvod-blog");
  sekce.setAttribute("aria-labelledby", "ch-clanek-blog-nadpis");
  const h2 = el("h2", "ch-uvod-sekce__nadpis", "Z blogu");
  h2.id = "ch-clanek-blog-nadpis";
  const vse = el("a", "ch-uvod-sekce__vse ch-tlacitko-obrys", "Všechny články");
  vse.href = rubrika;
  sekce.append(h2, vse, obal);
  clanek.after(sekce);
}

export function initClanek() {
  if (!document.body.classList.contains("type-post")) return;
  const clanek = document.querySelector(".news-item-detail");
  if (!clanek) return;
  ilustrace();
  zBlogu(clanek).catch(() => {});   // bez sekce se nic nerozbije
}
