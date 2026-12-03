/**
 * Vytáhne z originálního CSS Shoptetu (šablona Classic, main-11) jen pravidla viditelnosti:
 * co je ve výchozím stavu skryté a co se ukáže po přidání stavové třídy Shoptet JS (.visible, .active, .in, .open…).
 * Vzhled (barvy, rozměry, písmo) se nepřebírá – ten děláme sami podle Figmy.
 *
 * Výstup: src/css/base/shoptet-states.css (generovaný, ručně neupravovat – spusť znovu po změně šablony Shoptetu).
 * Spuštění: npx tsx scripts/extract-shoptet-states.ts [url-css]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";
import { ROOT } from "./lib/env.ts";

const URL_CSS = process.argv[2] ?? "https://cdn.myshoptet.com/prj/dist/master/shop/dist/main-11.less.a5b6130dbfbdd2f3e708.css";
const CACHE = join(ROOT, "vendor", "shoptet-main-11.css");
const VYSTUP = join(ROOT, "src", "css", "base", "shoptet-states.css");
const PREFIX = "body.blank-mode-css";

// vlastnosti, které rozhodují o viditelnosti / dostupnosti prvku
const VLASTNOSTI = new Set(["display", "visibility"]);
// stavové třídy, které přepíná Shoptet JS (nebo Bootstrap 3, na kterém Shoptet stojí)
// včetně tříd na <body>, např. .cart-window-visible, .menu-helper-visible, .msg-visible, .user-action-visible
const STAVY = /\.(visible|active|open|opened|expanded|in|show|selected|unveiled|displayed|hidden|collapse|collapsing|fade|sr-only|[\w-]+-(visible|active|open|opened|expanded|hidden)|(visible|hidden)-[\w-]+)(?![\w-])/;

async function nactiCss(): Promise<string> {
  if (existsSync(CACHE)) return readFileSync(CACHE, "utf8");
  const res = await fetch(URL_CSS);
  if (!res.ok) throw new Error(`Stažení CSS Shoptetu selhalo: HTTP ${res.status}`);
  const css = await res.text();
  mkdirSync(join(ROOT, "vendor"), { recursive: true });
  writeFileSync(CACHE, css);
  return css;
}

/** Přidá prefix body.blank-mode-css; selektory začínající html/body slučuje, aby neztratily smysl. */
function sPrefixem(selektor: string): string {
  const s = selektor.trim();
  if (/^html\b/.test(s)) return s.replace(/^html((?:[.#:[][^\s>+~]*)?)/, `html$1 ${PREFIX}`).replace(` ${PREFIX} body`, ` ${PREFIX}`);
  if (/^body\b/.test(s)) return s.replace(/^body/, PREFIX);
  // Stavové třídy …-visible (login-window-visible, menu-helper-visible…) dává Shoptet JS na <body>, i když je selektor
  // v jeho CSS bez „body“. S mezerou za prefixem by pravidlo nikdy neplatilo (např. se neotevřelo okno přihlášení),
  // proto obě varianty: třída na body i na potomkovi (u některých, např. submenu-visible, to není jisté).
  if (/^(?::where\([^)]*\))*\.[\w-]+-visible(?![\w-])/.test(s)) return `${PREFIX}${s},\n${PREFIX} ${s}`;
  return `${PREFIX} ${s}`;
}

const zdroj = postcss.parse(await nactiCss());
const vystup = postcss.root();
let pocet = 0;

// 1. průchod: všechny selektory, které něco skrývají
const skryteSelektory: string[] = [];
zdroj.walkRules((rule: Rule) => {
  const skryva = rule.nodes.some(
    (n: any) => n.type === "decl" && n.prop === "display" && n.value.replace(/\s*!important/, "") === "none",
  );
  if (skryva) skryteSelektory.push(...rule.selectors.map((s) => s.trim()));
});

zdroj.walkRules((rule: Rule) => {
  // keyframes apod. přeskočit
  if (rule.parent?.type === "atrule" && /keyframes/.test((rule.parent as any).name)) return;
  const decls = rule.nodes.filter((n) => n.type === "decl" && VLASTNOSTI.has(n.prop));
  if (!decls.length) return;
  const skryva = decls.some((d: any) => d.value.replace(/\s*!important/, "") === "none" || d.value.startsWith("hidden"));
  const stavovy = STAVY.test(rule.selector);
  // „zase ukaž“ bez stavové třídy: selektor je zpřesněním skrytého selektoru
  // (např. skryto .top-navigation-bar .container>div → ukázat …>div.top-navigation-tools)
  const zpresnuje = !skryva && rule.selectors.some((s) => skryteSelektory.some((h) => s.startsWith(h) && s.length > h.length));
  if (!skryva && !stavovy && !zpresnuje) return;

  const nove = postcss.rule({ selector: rule.selectors.map(sPrefixem).join(",\n") });
  for (const d of decls) nove.append(d.clone());

  // zachovat obalující @media / @supports
  let cil: postcss.Container = vystup;
  const obaly: postcss.AtRule[] = [];
  for (let p = rule.parent; p && p.type === "atrule"; p = p.parent as any) obaly.unshift(p as postcss.AtRule);
  for (const o of obaly) {
    const posledni = cil.last;
    if (posledni?.type === "atrule" && posledni.name === o.name && posledni.params === o.params) cil = posledni;
    else {
      const a = postcss.atRule({ name: o.name, params: o.params });
      cil.append(a);
      cil = a;
    }
  }
  cil.append(nove);
  pocet++;
});

const hlavicka = `/*
 * GENEROVÁNO scripts/extract-shoptet-states.ts – ručně neupravovat.
 * Pravidla viditelnosti z CSS Shoptetu (Classic, main-11): výchozí skrytí a stavové třídy Shoptet JS.
 * Zdroj: ${URL_CSS}
 * Pravidel: ${pocet}
 */
@layer shoptet-states {
`;
writeFileSync(VYSTUP, hlavicka + vystup.toString().replace(/^/gm, "  ") + "\n}\n");
console.log(`Hotovo: ${pocet} pravidel → ${VYSTUP}`);
