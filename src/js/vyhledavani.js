/**
 * Výsledky vyhledávání (body.type-search) podle Figmy (Utility Pages, export 17. 12. 2026):
 * - nadpisy sekcí: „Nalezeno v kategoriích“, „Nalezeno v článcích (N)“, „Nalezeno v produktech“, „Nic nenalezeno“
 *   (Shoptet: „Kategorie“, „Články“, „Produkty“, „Produkty nebyly nalezeny“) – jen v češtině, jiné jazyky nechá Shoptetu;
 * - kategorie dostanou obrázek z menu v hlavičce (Shoptet ve výsledcích vypisuje jen odkaz). Kategorie bez obrázku
 *   v menu (např. hlavní /kava/) zůstane jen s názvem.
 */
const CS = () => (document.documentElement.lang || "cs").startsWith("cs");

function nadpisy() {
  if (!CS()) return;
  const kat = document.querySelector("#search-group-categories > h4");
  if (kat) kat.textContent = "Nalezeno v kategoriích";
  const cl = document.querySelector("#search-group-articles > h4");
  if (cl) {
    const pocet = document.querySelectorAll("#search-group-articles li").length;
    cl.textContent = `Nalezeno v článcích (${pocet})`;
  }
  const vse = document.querySelector("#search-group-articles .display-results-group");
  if (vse) vse.textContent = "Zobrazit vše";
  const prod = document.querySelector("#products-found .search-products-heading");
  if (prod) prod.textContent = document.querySelector("#products-found .product") ? "Nalezeno v produktech" : "Nic nenalezeno";
}

function obrazkyKategorii() {
  const zMenu = new Map();
  for (const img of document.querySelectorAll("#navigation a img")) {
    const href = img.closest("a")?.getAttribute("href");
    const src = img.getAttribute("data-src") || img.getAttribute("src");
    if (href && src && !zMenu.has(href)) zMenu.set(new URL(href, location.href).pathname, src);
  }
  for (const a of document.querySelectorAll("#search-group-categories a")) {
    if (a.querySelector("img")) continue;
    const text = document.createElement("span");
    text.className = "ch-hledani-kat__text";
    text.append(...a.childNodes);
    a.append(text);
    const src = zMenu.get(new URL(a.href, location.href).pathname);
    if (!src) continue;
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    a.prepend(img);
  }
}

export function initVyhledavani() {
  if (!document.body.classList.contains("type-search")) return;
  nadpisy();
  obrazkyKategorii();
}
