/**
 * Správa kódu v hlavičce/patičce testovacího shopu 823520 přes /api/template-include.
 * Pracuje VÝHRADNĚ s tokenem SHOPTET_TOKEN_TEST (nikdy produkce).
 *
 *   npx tsx scripts/deploy.ts backup     – stáhne aktuální stav do backups/template-include-<čas>.json (jen čtení)
 *   (deploy a rollback doplníme, až bude první CSS – zápis jen po souhlasu)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/env.ts";
import { api } from "./lib/shoptet.ts";

async function zaloha(): Promise<string> {
  const data = await api("GET", "/api/template-include");
  mkdirSync(join(ROOT, "backups"), { recursive: true });
  const soubor = join(ROOT, "backups", `template-include-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(soubor, JSON.stringify(data, null, 2));
  const polozky: any[] = data?.data?.snippets ?? data?.data?.templateIncludes ?? [];
  console.log(`Záloha: ${soubor}`);
  console.log(`Klíče odpovědi: ${Object.keys(data?.data ?? {}).join(", ")}`);
  for (const p of polozky) console.log(`  ${p.location ?? "?"}: ${(p.html ?? "").length} znaků`);
  return soubor;
}

const prikaz = process.argv[2];
if (prikaz === "backup") await zaloha();
else {
  console.error("Použití: npx tsx scripts/deploy.ts backup");
  process.exit(1);
}
