/**
 * Košík a pokladna (body.ordering-process) podle Figmy „Košík, doprava a platba“ (desktop, export 12. 12. 2026).
 *  - Pokladna: Shoptet tu patičku nevypisuje → z boxu „Potřebujete pomoc?“ (kontakty z administrace) uděláme
 *    zjednodušenou černou patičku podle návrhu (nadpis, e-mail, telefon, ©).
 *  - Košík (/kosik/): u položek doplníme chuť, gramáž a cenu za kg (variants.json), „Mám slevový kód“ rozbalí
 *    formulář kupónu, doprava zdarma dostane ukazatel a související produkty (Shoptet je má jako malé řádky pod
 *    každou položkou) seskupíme do bloku 4 karet „Ostatní zákazníci také nakoupili“.
 * Shoptet obsah košíku po změně počtu překreslí (AJAX) → úpravy hlídá MutationObserver a jsou opakovatelné.
 */
import { jeKc, nactiData, popisChuti, vylepsiNoveKarty } from "./karta.js";

const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
};
const kc = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 });
const cislo = (text) => {
  const n = parseFloat((text ?? "").replace(/[^\d,.-]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

/* ── patička pokladny ── */
function patickaPokladny() {
  if (document.querySelector(".ch-pokladna-paticka")) return;
  const box = document.querySelector(":is(.checkout-box-wrapper, #checkoutSidebar .checkout-box) .contact-box");
  const paticka = el("footer", "ch-pokladna-paticka");
  paticka.setAttribute("aria-label", "Kontakty");
  const vnitrek = el("div", "ch-pokladna-paticka__in");
  vnitrek.append(el("h2", "ch-pokladna-paticka__nadpis", "Potřebujete pomoc?"));
  const seznam = el("ul", "ch-pokladna-paticka__kontakty");
  const mail = box?.querySelector(".mail a");
  const tel = box?.querySelector(".cellphone a, .tel a");
  for (const [a, trida] of [[mail, "mail"], [tel, "telefon"]]) {
    if (!a) continue;
    const li = el("li", `ch-pokladna-paticka__${trida}`);
    const odkaz = el("a", "", a.textContent.replace(/\s+/g, " ").trim());
    odkaz.href = a.getAttribute("href");
    li.append(odkaz);
    seznam.append(li);
  }
  if (seznam.children.length) vnitrek.append(seznam);
  vnitrek.append(el("p", "ch-pokladna-paticka__copy", "© Chroast Coffee Roasters"));
  paticka.append(vnitrek);
  (document.querySelector(".overall-wrapper") ?? document.body).append(paticka);
}

/* ── řádky košíku ── */
async function radky() {
  const tr = [...document.querySelectorAll(".cart-table tr.removeable:not([data-ch])")];
  if (!tr.length) return;
  const data = await nactiData();
  for (const r of tr) {
    if (r.dataset.ch) continue;
    r.dataset.ch = "1";
    const produkt = data?.get(r.dataset.microIdentifier);
    const priceId = Number(r.querySelector(".quantity-form input[name=priceId]")?.value);
    const varianta = produkt?.varianty.find((v) => v.priceId === priceId);
    const odkaz = r.querySelector(".p-name a.main-link");
    const varText = odkaz?.querySelector(".main-link-variant")?.textContent.trim() ?? "";

    if (produkt) {
      const chut = popisChuti(produkt);
      if (chut) r.querySelector(".p-name")?.append(el("p", "ch-kos-chut", chut));
    }
    const gramaz = el("td", "ch-kos-gramaz", varianta?.label ?? varText);
    const varSpan = odkaz?.querySelector(".main-link-variant"); // telefon: hmotnost pod názvem – stejný zápis jako sloupec („250 g“)
    if (varSpan && varianta?.label) varSpan.textContent = varianta.label;
    // Kč/kg z ceny položky celkem ÷ počet kusů (Shoptet ji účtuje tomuto zákazníkovi – ceník, množstevní sleva);
    // „Cena za m. j.“ v košíku množstevní slevu nezahrnuje. Měrnou cenu Shoptet do košíku nevypisuje.
    const celkem = r.querySelector(".p-total .price-final")?.textContent.replace(/\s+/g, " ").trim() ?? "";
    const ks = Number(r.querySelector(".quantity input.amount")?.value) || 1;
    const m = celkem.match(/\d(?:[\d\s\u00a0.]*\d)?(?:,\d+)?/);
    const zaKus = celkem;
    const cisloZaKus = m ? Number(m[0].replace(/[\s\u00a0.]/g, "").replace(",", ".")) / ks : 0;
    let textKg = "";
    if (varianta?.gramy && cisloZaKus) {
      const des = jeKc() ? 0 : 2;
      const f = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: des, maximumFractionDigits: des });
      textKg = `${zaKus.replace(m[0], f.format((cisloZaKus * 1000) / varianta.gramy))}/kg`.replace(/ Kč\/kg$/, " Kč/kg");
    } else if (varianta?.cenaZaKg && jeKc()) textKg = `${kc.format(varianta.cenaZaKg)} Kč/kg`;
    const kg = el("td", "ch-kos-kg", textKg);
    r.querySelector(".p-total")?.before(gramaz, kg);

    // sleva zákazníka (velkoobchod: množstevní / skupinová) – Shoptet ji vypíše v .p-discount jako „5 %“ (i „0 %“ a „–“)
    const sleva = r.querySelector(".p-discount");
    const procent = Number(sleva?.textContent.replace(/Sleva/i, "").match(/(\d+(?:[.,]\d+)?)\s*%/)?.[1].replace(",", ".") ?? 0);
    if (sleva && procent > 0) {
      sleva.classList.add("ch-kos-sleva");
      sleva.replaceChildren(el("span", "ch-kos-sleva__stitek", `Sleva ${new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 }).format(procent)} %`));
    }
    // tlačítka množství: Shoptet má pořadí [pole, +, −] → CSS je přeřadí na [−, pole, +]
  }
}

/* ── slevový kód: odkaz „Mám slevový kód“ rozbalí formulář ── */
function slevovyKod() {
  const kupon = document.querySelector(".cart-summary .discount-coupon:not([data-ch])");
  if (!kupon) return;
  kupon.dataset.ch = "1";
  const form = kupon.querySelector("form");
  if (!form) return;
  const btn = el("button", "ch-kupon-odkaz", "Mám slevový kód");
  btn.type = "button";
  btn.setAttribute("aria-expanded", "false");
  const id = "ch-kupon-form";
  form.id ||= id;
  btn.setAttribute("aria-controls", form.id);
  // formulář je skrytý v CSS (bez posunu obsahu); s chybou kupónu (hláška Shoptetu) ho necháme otevřený
  const prepni = (otevrit) => {
    kupon.classList.toggle("ch-otevreno", otevrit);
    btn.setAttribute("aria-expanded", String(otevrit));
  };
  prepni(kupon.querySelector(".msg, .error, .has-error") !== null);
  btn.addEventListener("click", () => {
    const otevrit = !kupon.classList.contains("ch-otevreno");
    prepni(otevrit);
    if (otevrit) form.querySelector("input[type=text]")?.focus();
  });
  kupon.prepend(btn);
}

/* ── doprava zdarma: ukazatel (podíl = cena / (cena + zbývá)) ── */
function dopravaZdarma() {
  const blok = document.querySelector(".cart-summary .extra.delivery");
  if (!blok || blok.querySelector(".ch-doprava-ukazatel")) return;
  const silne = blok.querySelectorAll("strong");
  const zbyva = silne.length > 1 ? cislo(silne[0].textContent) : 0;
  const cena = cislo(document.querySelector("[data-testid=recapFullPrice]")?.textContent);
  let podil = zbyva === 0 ? 1 : cena / (cena + zbyva);
  if (!Number.isFinite(podil)) return;
  podil = Math.min(1, Math.max(0, podil));
  blok.classList.toggle("ch-zdarma", podil >= 1);
  blok.querySelector(".price-range")?.remove(); // případný ukazatel Shoptetu nahradíme jednotným
  const ukazatel = el("div", "ch-doprava-ukazatel");
  ukazatel.setAttribute("aria-hidden", "true");
  const vypln = el("span", "");
  vypln.style.setProperty("--podil", podil.toFixed(3));
  ukazatel.append(vypln);
  blok.append(ukazatel);
}

/* ── souhrn: popisky bez dvojtečky ── */
function souhrn() {
  for (const s of document.querySelectorAll(".summary-wrapper .price-label")) {
    const t = s.textContent.trim().replace(/:$/, "");
    if (s.textContent !== t) s.textContent = t;
  }
}

/* ── Ostatní zákazníci také nakoupili: karty ze souvisejících produktů ── */
async function doporuceni() {
  const obal = document.querySelector("#cart-wrapper");
  if (!obal || document.querySelector(".ch-kos-doporuceni")) return;
  const vKosiku = new Set([...document.querySelectorAll(".cart-table tr.removeable a.main-link")].map((a) => a.getAttribute("href")));
  const odkazy = [...new Set([...document.querySelectorAll(".cart-table tr.related .cart-related-name")].map((a) => a.getAttribute("href")))].filter(
    (h) => h && !vKosiku.has(h),
  );
  if (!odkazy.length) return;
  const data = await nactiData();
  if (!data) return;
  const podleUrl = new Map([...data.values()].map((p) => [p.url, p]));
  const produkty = odkazy.map((h) => podleUrl.get(h)).filter((p) => p?.fotky?.length).slice(0, 4);
  if (!produkty.length || document.querySelector(".ch-kos-doporuceni")) return;

  // fotky karet: stejná cesta jako obrázky v košíku, jen velikost „detail“ (423 px)
  const vzor = document.querySelector(".cart-table .cart-p-image img")?.getAttribute("src") ?? "";
  const zaklad = vzor.includes("/related/") ? vzor.slice(0, vzor.indexOf("/related/")) + "/detail/" : null;
  if (!zaklad) return;

  const sekce = el("section", "ch-kos-doporuceni");
  sekce.setAttribute("aria-labelledby", "ch-kos-doporuceni-nadpis");
  const h2 = el("h2", "ch-kos-doporuceni__nadpis", "Ostatní zákazníci také nakoupili");
  h2.id = "ch-kos-doporuceni-nadpis";
  const mrizka = el("div", "products products-page products-block ch-kos-karty");
  for (const p of produkty) {
    const od = p.varianty.length ? Math.min(...p.varianty.map((v) => v.cena)) : null;
    const obal = el("div", "product");
    const karta = el("div", "p");
    karta.dataset.microIdentifier = p.guid;
    const aObr = el("a", "image");
    aObr.href = p.url;
    const img = el("img", "");
    img.src = zaklad + p.fotky[0];
    img.alt = p.nazev;
    img.width = img.height = 423;
    img.loading = "lazy";
    aObr.append(img);
    const pIn = el("div", "p-in");
    const pInIn = el("div", "p-in-in");
    const aNazev = el("a", "name");
    aNazev.href = p.url;
    aNazev.append(el("span", "", p.nazev));
    pInIn.append(aNazev);
    const spodek = el("div", "p-bottom");
    const nabidka = el("div", "");
    if (od != null) nabidka.dataset.microPrice = String(od);
    const ceny = el("div", "prices");
    const cena = el("div", "price price-final");
    cena.append(el("strong", "", od != null && jeKc() ? `od ${kc.format(od)} Kč` : "")); // v jiné měně cenu doplní karta od Shoptetu
    ceny.append(cena);
    const tools = el("div", "p-tools");
    const detail = el("a", "btn btn-primary", "Detail");
    detail.href = p.url;
    tools.append(detail);
    nabidka.append(ceny, tools);
    spodek.append(nabidka);
    pIn.append(pInIn, spodek);
    karta.append(aObr, pIn);
    if (p.varianty.length) karta.append(el("div", "widget-parameter-wrapper"));
    obal.append(karta);
    mrizka.append(obal);
  }
  sekce.append(h2, mrizka);
  obal.after(sekce);
  vylepsiNoveKarty();
}

function upravKosik() {
  if (!document.querySelector("#cart-wrapper .cart-table")) return;
  radky();
  slevovyKod();
  dopravaZdarma();
  souhrn();
  doporuceni();
}

export function initKosik() {
  if (!document.body.classList.contains("ordering-process")) return;
  patickaPokladny();
  const obal = document.querySelector("#cart-wrapper");
  if (!obal) return;
  upravKosik();
  // Shoptet po změně počtu nahradí celý #cart-wrapper → hlídat rodiče
  let ceka = false;
  new MutationObserver(() => {
    if (ceka) return;
    ceka = true;
    requestAnimationFrame(() => {
      ceka = false;
      upravKosik();
    });
  }).observe(obal.parentElement ?? document.body, { childList: true, subtree: true });
}
