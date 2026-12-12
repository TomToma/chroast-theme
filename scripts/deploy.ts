/**
 * Správa kódu v hlavičce/patičce testovacího shopu 823520 přes /api/template-include.
 * Pracuje VÝHRADNĚ s tokenem SHOPTET_TOKEN_TEST (nikdy produkce).
 *
 *   npx tsx scripts/deploy.ts backup     – stáhne aktuální stav do backups/ (jen čtení)
 *   npx tsx scripts/deploy.ts deploy     – záloha → ověření souboru na jsDelivr → POST common-header s odkazem na dist/chroast.css
 *                                          (verze = hash aktuálního commitu, který musí být pushnutý)
 *   npx tsx scripts/deploy.ts rollback [soubor-zalohy]
 *                                        – vrátí stav ze zálohy (výchozí: předposlední záloha = stav před posledním deployem)
 */
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/env.ts";
import { api } from "./lib/shoptet.ts";

const REPO = "TomToma/chroast-theme";
// Hostitel jsDelivr. 12. 12. 2026 výpadek DNS u jsDelivr: cdn.jsdelivr.net vrací části světa NXDOMAIN
// (servery Gcore), proto oficiální záložní fastly.jsdelivr.net (stejný obsah). Po opravě vrátit na "cdn.jsdelivr.net".
const CDN = "fastly.jsdelivr.net";
const LOKACE = ["common-header", "common-footer", "order-confirmed"] as const;
type Snippet = { location: string; html: string };
const ZALOHY = join(ROOT, "backups");

async function zaloha(): Promise<string> {
  const data = await api("GET", "/api/template-include");
  mkdirSync(ZALOHY, { recursive: true });
  const soubor = join(ZALOHY, `template-include-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(soubor, JSON.stringify(data, null, 2));
  const snippets: Snippet[] = data?.data?.snippets ?? [];
  console.log(`Záloha: ${soubor} (${snippets.map((s) => `${s.location} ${s.html.length} zn.`).join(", ") || "prázdné"})`);
  return soubor;
}

function commit(): string {
  const sha = execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim();
  if (execSync("git status --porcelain -- dist src", { cwd: ROOT }).toString().trim())
    throw new Error("V dist/ nebo src/ jsou necommitnuté změny – nejdřív build, commit a push.");
  const remote = execSync("git ls-remote origin HEAD", { cwd: ROOT }).toString().split("\t")[0];
  if (remote !== sha) throw new Error(`Commit ${sha.slice(0, 7)} není pushnutý na GitHub (origin má ${remote.slice(0, 7)}).`);
  return sha;
}

function hlavicka(sha: string): string {
  const zaklad = `https://${CDN}/gh/${REPO}@${sha}/dist/`;
  return [
    `<!-- Chroast šablona ${sha.slice(0, 7)} – spravuje scripts/deploy.ts, ručně neupravovat -->`,
    `<link rel="preconnect" href="https://${CDN}" crossorigin>`,
    // hlavní písmo (Dosis) – čeština potřebuje latin i latin-ext
    `<link rel="preload" href="${zaklad}fonts/dosis-latin.woff2" as="font" type="font/woff2" crossorigin>`,
    `<link rel="preload" href="${zaklad}fonts/dosis-latin-ext.woff2" as="font" type="font/woff2" crossorigin>`,
    `<link rel="stylesheet" href="${zaklad}chroast.css">`,
    `<script src="${zaklad}chroast.js" defer></script>`,
  ].join("\n");
}

async function deploy() {
  const sha = commit();
  const html = hlavicka(sha);
  if (html.length > 8192) throw new Error(`Hlavička má ${html.length} znaků, limit je 8192.`);

  const url = html.match(/href="(https:\/\/[a-z]+\.jsdelivr\.net[^"]+\.css)"/)![1];
  const res = await fetch(url);
  if (!res.ok || !res.headers.get("content-type")?.includes("text/css"))
    throw new Error(`jsDelivr soubor nevrací CSS: HTTP ${res.status} ${res.headers.get("content-type")}`);

  await zaloha();
  await api("POST", "/api/template-include", { data: { snippets: [{ location: "common-header", html }] } });
  console.log(`Nasazeno: common-header → ${url}`);
  await zaloha(); // stav po nasazení
}

async function rollback(soubor?: string) {
  const zalohy = readdirSync(ZALOHY).filter((f) => f.startsWith("template-include-")).sort();
  // poslední záloha = stav po deployi, předposlední = stav před ním
  const cil = soubor ?? join(ZALOHY, zalohy[zalohy.length - 2] ?? "");
  if (!cil || !zalohy.length) throw new Error("Není k dispozici záloha pro rollback.");
  const puvodni: Snippet[] = JSON.parse(readFileSync(cil, "utf8"))?.data?.snippets ?? [];
  console.log(`Rollback na: ${cil}`);
  await zaloha();

  if (puvodni.length) await api("POST", "/api/template-include", { data: { snippets: puvodni } });
  const aktualni: Snippet[] = (await api("GET", "/api/template-include"))?.data?.snippets ?? [];
  for (const s of aktualni) {
    if (!puvodni.some((p) => p.location === s.location) && LOKACE.includes(s.location as any)) {
      await api("DELETE", `/api/template-include/${s.location}`);
      console.log(`  smazáno: ${s.location}`);
    }
  }
  console.log("Rollback hotový.");
}

const [prikaz, arg] = process.argv.slice(2);
if (prikaz === "backup") await zaloha();
else if (prikaz === "deploy") await deploy();
else if (prikaz === "rollback") await rollback(arg);
else {
  console.error("Použití: npx tsx scripts/deploy.ts backup|deploy|rollback [soubor]");
  process.exit(1);
}
