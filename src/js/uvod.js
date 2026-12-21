/**
 * Hlavní stránka (Figma Homepage).
 * Instagram: prvek Shoptetu „Instagram“ (Vzhled → Prvky, levý sloupec; rozvržení HP = dva sloupce) vypíše fotky
 * do .sidebar-left .box-instagram. Přesuneme je do sekce „Sleduj nás na Instagramu“ na konci stránky,
 * levý sloupec je skrytý v CSS (uvod.css). Na testu (zaheslovaný e-shop) vypisuje Shoptet fotky jen přihlášenému správci.
 */
const el = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

function instagram() {
  const widget = document.querySelector(".sidebar .box-instagram .instagram-widget");
  const obsah = document.querySelector("main#content");
  if (!widget || !obsah || document.querySelector(".ch-instagram")) return;
  const fotky = [...widget.querySelectorAll(":scope > a[href]")].filter((a) => a.querySelector("img"));
  if (!fotky.length) return;
  const profil = widget.querySelector(".instagram-follow-btn a")?.href ?? "https://www.instagram.com/";

  const sekce = el("section", "ch-instagram");
  sekce.setAttribute("aria-labelledby", "ch-instagram-nadpis");
  const hlava = el("div", "ch-instagram__hlava");
  const h2 = el("h2", "ch-instagram__nadpis", "Sleduj nás na Instagramu");
  h2.id = "ch-instagram-nadpis";
  const follow = el("a", "ch-instagram__follow", "Dej nám follow");
  follow.href = profil;
  follow.target = "_blank";
  follow.rel = "noopener";
  hlava.append(h2, follow);

  const pas = el("ul", "ch-instagram__fotky");
  for (const a of fotky.slice(0, 8)) {
    const li = el("li", "");
    const img = a.querySelector("img");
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
  sekce.append(hlava, pas);
  obsah.append(sekce);
}

export function initUvod() {
  if (!document.body.classList.contains("type-index")) return;
  instagram();
}
