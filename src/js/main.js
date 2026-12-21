/**
 * Chroast – vstupní JS. Načítá se s `defer` z hlavičky (po skriptech Shoptetu, které jsou v těle stránky).
 * Data (variants.json) leží ve stejné složce jako tento soubor.
 */
import { initKarty } from "./karta.js";
import { initFiltry } from "./filtry.js";
import { initPaticka } from "./paticka.js";
import { initOkna } from "./okna.js";
import { initVypis } from "./vypis.js";
import { initPridano } from "./pridano.js";
import { initKosik } from "./kosik.js";
import { initPokladna } from "./pokladna.js";
import { initVyhledavani } from "./vyhledavani.js";
import { initHlasky } from "./hlasky.js";
import { initHlavicka } from "./hlavicka.js";
import { initDetail } from "./detail.js";
import { initUvod } from "./uvod.js";
import { initClanek } from "./clanek.js";
import { initUcet } from "./ucet.js";

const zaklad = (document.currentScript?.src ?? "").replace(/[^/]*$/, "");

function start() {
  if (!document.body.classList.contains("blank-mode-css")) return;
  initKarty(`${zaklad}variants.json`);
  initFiltry();
  initPaticka();
  initOkna();
  initVypis();
  initPridano();
  initKosik();
  initPokladna();
  initVyhledavani();
  initHlasky();
  initHlavicka();
  initDetail();
  initUvod();
  initClanek();
  initUcet();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

// plynulý scroll (reset.css) zapnout až po načtení – úvodní skok na kotvu z adresy zůstane okamžitý
const nacteno = () => setTimeout(() => document.body.classList.add("ch-nacteno"), 1000);
if (document.readyState === "complete") nacteno();
else addEventListener("load", nacteno, { once: true });
