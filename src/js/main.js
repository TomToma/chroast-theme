/**
 * Chroast – vstupní JS. Načítá se s `defer` z hlavičky (po skriptech Shoptetu, které jsou v těle stránky).
 * Data (variants.json) leží ve stejné složce jako tento soubor.
 */
import { initKarty } from "./karta.js";

const zaklad = (document.currentScript?.src ?? "").replace(/[^/]*$/, "");

function start() {
  if (!document.body.classList.contains("blank-mode-css")) return;
  initKarty(`${zaklad}variants.json`);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
