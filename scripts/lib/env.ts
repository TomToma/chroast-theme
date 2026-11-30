/**
 * Načte proměnné z .env v kořeni projektu do process.env (proměnné prostředí mají přednost).
 * Hodnoty nikdy nevypisuje – chybové hlášky obsahují jen názvy proměnných.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const soubor = join(ROOT, ".env");
if (existsSync(soubor)) {
  for (const radek of readFileSync(soubor, "utf8").split(/\r?\n/)) {
    const m = radek.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || m[1] in process.env) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

export function vyzaduj(nazev: string): string {
  const hodnota = process.env[nazev];
  if (!hodnota) throw new Error(`Chybí proměnná ${nazev} v .env`);
  return hodnota;
}
