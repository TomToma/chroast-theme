/**
 * Zákaznické centrum – detail objednávky (/klient/objednavky/?code=…), vzhled v pages/ucet.css. PROZATÍMNÍ – BEZ NÁVRHU,
 * rozložení podle vzoru z brainmarket.cz (dohoda 21. 12.): stav a „Znovu nakoupit“, obsah objednávky s fotkami, souhrn, adresy.
 * HTML Shoptetu zůstává (bez JS se ukáže jen jako zjednodušená tabulka), skript doplní jen:
 *  - „Vytvořena …“ a stav objednávky jako štítek místo „Datum objednávky: … / Stav nákupu: …“
 *  - nadpis „Obsah objednávky“ místo „Detaily objednávky“
 *  - fotky produktů (z variants.json, jinak og:image z detailu produktu) do připraveného místa – bez posunu obsahu
 *  - cenu za kus jen u položek s více kusy; řádky dopravy a platby (ikona), „Zdarma“ místo 0 Kč
 */
import { nactiData } from "./karta.js";

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

/** …/usr/<e-shop>/user/shop/detail/ – odvozeno z loga (doména CDN se na testu a produkci liší) */
function zakladFotek() {
  const logo = document.querySelector('img[src*="/usr/"][src*="/user/"]')?.src;
  return logo ? logo.slice(0, logo.indexOf("/user/")) + "/user/shop/detail/" : null;
}

async function fotkaZDetailu(url) {
  try {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) return null;
    const d = new DOMParser().parseFromString(await r.text(), "text/html");
    return d.querySelector('meta[property="og:image"]')?.content ?? null;
  } catch {
    return null;
  }
}

function hlavicka(obsah) {
  const info = [...obsah.children].find((e) => e.tagName === "DIV" && e.querySelector(".btn") && !e.classList.contains("row"));
  const p = info?.querySelector("p");
  if (!p) return;
  const text = p.textContent.replace(/\s+/g, " ");
  const datum = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}:\d{2})/);
  const stav = p.querySelector("strong")?.textContent.trim();
  if (!datum) return;
  const novy = el("p", "ch-obj-hlavicka");
  novy.append(el("span", "ch-obj-datum", `Vytvořena ${+datum[1]}. ${+datum[2]}. ${datum[3]} ${datum[4]}`));
  if (stav) novy.append(el("span", "status", stav));
  p.replaceWith(novy);
}

async function polozky(tabulka) {
  const radky = [...tabulka.querySelectorAll("tbody > tr:not(.row-summary)")];
  const zbozi = radky.filter((tr) => tr.querySelector(".p-name__itemLink"));
  const ostatni = radky.filter((tr) => !tr.querySelector(".p-name__itemLink"));
  ostatni.forEach((tr, i) => tr.classList.add(i === 0 ? "ch-obj-doprava" : i === 1 ? "ch-obj-platba" : "ch-obj-jine"));
  zbozi.forEach((tr) => tr.classList.add("ch-obj-zbozi"));

  for (const tr of radky) {
    const ks = parseFloat((tr.cells[1]?.querySelector("strong") ?? tr.cells[1])?.textContent.replace(",", ".")) || 0; // buňka začíná popiskem „Množství“
    if (ks > 1) tr.classList.add("ch-obj-vice-ks");
    const cena = tr.cells[6]?.querySelector("strong");
    if (cena && !tr.querySelector(".p-name__itemLink") && /^0(,0+)?\s*(Kč|€)$/.test(cena.textContent.trim())) cena.textContent = "Zdarma";
  }

  const data = await nactiData();
  const zaklad = zakladFotek();
  await Promise.all(zbozi.map(async (tr) => {
    const odkaz = tr.querySelector(".p-name__itemLink");
    const cesta = new URL(odkaz.href, location.href).pathname;
    const produkt = data?.get(cesta);
    const src = produkt?.fotky?.[0] && zaklad ? zaklad + produkt.fotky[0] : await fotkaZDetailu(cesta);
    if (!src) return;
    const img = el("img", "ch-obj-foto");
    img.src = src;
    img.alt = "";
    img.width = img.height = 72;
    img.decoding = "async";
    tr.querySelector("td.p-name").append(img);
  }));
}

export function initUcet() {
  const tabulka = document.querySelector("body.customer-page .table-order-details");
  if (!tabulka) return;
  const obsah = tabulka.closest(".content-inner");
  document.body.classList.add("ch-obj-detail");
  hlavicka(obsah);
  for (const h2 of obsah.querySelectorAll(":scope > h2")) {
    if (/^Detaily objednávky/i.test(h2.textContent.trim())) h2.textContent = "Obsah objednávky";
  }
  polozky(tabulka);
}
