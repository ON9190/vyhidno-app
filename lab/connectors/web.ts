import type { Condition, Connector, LabListing } from "../types";
import { finalize } from "./util";

type Json = Record<string, unknown>;

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** Збирає вузли Product з JSON-LD (враховує @graph і ItemList). */
export function productsFromJsonLd(html: string): Json[] {
  const found: Json[] = [];
  const visit = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== "object") return;
    const o = n as Json;
    if (asArray(o["@type"] as string | string[] | undefined).includes("Product")) found.push(o);
    if (o["@graph"]) visit(o["@graph"]);
    if (o.itemListElement) visit(asArray(o.itemListElement as Json | Json[]).map((e) => (e as Json).item ?? e));
  };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1]));
    } catch {
      /* некоректний блок пропускаємо */
    }
  }
  return found;
}

const condOf = (s: unknown): Condition | undefined => (/UsedCondition|Refurbished/i.test(String(s ?? "")) ? "used" : /NewCondition/i.test(String(s ?? "")) ? "new" : undefined);

/**
 * Публічні сторінки зі структурованими даними schema.org/Product. УВІМКНЕНО ЛИШЕ для сайтів, що пройшли
 * ворота: запис у lab/allowlist.json (правила прочитано, автоматичний доступ дозволено, є цитата), robots.txt,
 * пауза між запитами. Для Facebook/Instagram заборонено назавжди; OLX потребує письмового дозволу.
 */
export const web: Connector = {
  id: "web",
  name: "Публічні сторінки (schema.org JSON-LD), лише з allowlist",
  basis: "gated-public-web",
  access: "none",
  env: [],
  note: "Параметр --urls=https://a,https://b (до 20). Без запису в lab/allowlist.json запит не виконується.",
  async run(ctx): Promise<LabListing[]> {
    const urls = (ctx.args.urls ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
    if (!urls.length) throw new Error("вкажіть --urls=https://…,https://…");
    const out: LabListing[] = [];
    for (const url of urls) {
      let html: string;
      try {
        const res = await ctx.http.get(url, { mode: "web", headers: { Accept: "text/html" } });
        if (res.status !== 200) {
          ctx.log(`пропущено ${new URL(url).hostname}: відповідь ${res.status}`);
          continue;
        }
        html = res.text;
      } catch (e) {
        ctx.log(`пропущено: ${(e as Error).message}`);
        continue;
      }
      const host = new URL(url).hostname;
      for (const p of productsFromJsonLd(html)) {
        const offers = asArray(p.offers as Json | Json[] | undefined);
        const prices = offers.map((o) => Number(o.price ?? o.lowPrice)).filter((n) => Number.isFinite(n) && n > 0);
        const name = typeof p.name === "string" ? p.name : "";
        const currency = String(offers[0]?.priceCurrency ?? "");
        if (!name || !prices.length || !currency) continue;
        const link = typeof p.url === "string" ? new URL(p.url, url).toString() : url;
        out.push(finalize({ source: `web:${host}`, sourceId: link, title: name, price: Math.min(...prices), currency, condition: condOf(offers[0]?.itemCondition), url: link }));
      }
    }
    return out;
  },
};
