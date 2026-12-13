/**
 * Minimální klient Shoptet Private API pro testovací shop 823520.
 * Token z SHOPTET_TOKEN_TEST, nikdy se nevypisuje. GET při 429/5xx opakuje, POST/DELETE nikdy.
 */
import { vyzaduj } from "./env.ts";

const BASE = "https://api.myshoptet.com";

export async function api<T = any>(metoda: "GET" | "POST" | "PATCH" | "DELETE", cesta: string, telo?: unknown): Promise<T> {
  for (let pokus = 1; ; pokus++) {
    const res = await fetch(BASE + cesta, {
      method: metoda,
      headers: {
        "Shoptet-Private-API-Token": vyzaduj("SHOPTET_TOKEN_TEST"),
        "Content-Type": "application/vnd.shoptet.v1.0",
      },
      body: telo === undefined ? undefined : JSON.stringify(telo),
    });
    const opakovat = metoda === "GET" && (res.status === 429 || res.status >= 500) && pokus < 4;
    if (opakovat) {
      const ra = res.headers.get("Retry-After");
      const ms = ra ? Math.max(1000, isNaN(+ra) ? Date.parse(ra) - Date.now() : +ra * 1000) : 2000 * pokus;
      await new Promise((r) => setTimeout(r, ms));
      continue;
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok || data.errors?.length) {
      const chyby = (data.errors ?? []).map((e: any) => `${e.errorCode}: ${e.message}`).join("; ");
      throw new Error(`${metoda} ${cesta} → HTTP ${res.status} ${chyby}`);
    }
    return data as T;
  }
}
