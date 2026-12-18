/**
 * Hlášky a informační lišta (viz components/hlasky.css).
 *  - Hlášky Shoptetu (.messages .msg): křížek, který hlášku hned zavře (Shoptet je jinak maže sám po pár sekundách).
 *    Shoptet je přidává i dodatečně (AJAX) → MutationObserver.
 *  - Informační lišta: Shoptet křížek vypisuje jako <div class="close"> → doplníme roli tlačítka, popisek a ovládání
 *    klávesnicí (Enter / mezerník = klik, zavření a zapamatování dál dělá Shoptet).
 *  - Hláška v košíku a pokladně (.site-msg-custom): Shoptet křížek nemá, návrh ano → zavře ji jen na této stránce.
 */

const CS = () => (document.documentElement.lang || "cs").startsWith("cs");

/** Hlášky jsou pod hlavičkou; s informační lištou nahoře je hlavička níž než její výška → změřit při zobrazení. */
function poziceHlasek() {
  const dole = document.querySelector("#header")?.getBoundingClientRect().bottom;
  if (dole > 0) document.documentElement.style.setProperty("--ch-hlaska-top", `${Math.round(dole)}px`);
}

function krizky(koren) {
  if (koren.querySelector(".msg:not(:has(.ch-hlaska-zavrit))")) poziceHlasek();
  for (const msg of koren.querySelectorAll(".msg")) {
    if (msg.querySelector(".ch-hlaska-zavrit")) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ch-hlaska-zavrit";
    btn.setAttribute("aria-label", CS() ? "Zavřít" : "Close");
    btn.addEventListener("click", () => msg.remove());
    msg.append(btn);
  }
}

function infolista() {
  const zavrit = document.querySelector(".site-msg.information .close");
  if (!zavrit || zavrit.hasAttribute("role")) return;
  zavrit.setAttribute("role", "button");
  zavrit.setAttribute("tabindex", "0");
  zavrit.setAttribute("aria-label", CS() ? "Zavřít oznámení" : "Close notice");
  zavrit.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      zavrit.click();
    }
  });
}

export function initHlasky() {
  infolista();
  const vKosiku = document.querySelector(".site-msg-custom");
  if (vKosiku) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ch-hlaska-zavrit";
    btn.setAttribute("aria-label", CS() ? "Zavřít oznámení" : "Close notice");
    btn.addEventListener("click", () => vKosiku.remove());
    vKosiku.append(btn);
  }
  const zpravy = document.querySelector(".messages");
  if (!zpravy) return;
  krizky(zpravy);
  new MutationObserver(() => krizky(zpravy)).observe(zpravy, { childList: true, subtree: true });
}
