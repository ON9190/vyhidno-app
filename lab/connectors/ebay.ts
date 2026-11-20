import { MODELS } from "../../src/lib/catalog";
import type { Condition, Connector, LabListing } from "../types";
import { finalize } from "./util";

interface Summary {
  itemId?: string;
  title?: string;
  price?: { value?: string; currency?: string };
  condition?: string;
  itemWebUrl?: string;
  itemLocation?: { country?: string };
  itemCreationDate?: string;
}

const cond = (s: string | undefined): Condition | undefined => {
  const t = (s ?? "").toLowerCase();
  if (!t) return undefined;
  if (/used|pre-owned|refurb|parts|open box/.test(t)) return "used";
  if (/new/.test(t)) return "new";
  return undefined;
};

/**
 * eBay Browse API: офіційний доступ із безкоштовним ключем (developer.ebay.com). Фільтр deliveryCountry:UA
 * залишає лише лоти з доставкою в Україну. Увага: живих запитів без вашого ключа я не робив, тож формат
 * відповіді перевірено лише за документацією й тестами з імітацією. Перед довгим зберіганням даних
 * прочитайте ліцензію eBay (вимоги до оновлення й показу).
 */
export const ebay: Connector = {
  id: "ebay",
  name: "eBay Browse API (світові ціни, доставка в Україну)",
  basis: "official-api",
  access: "free-key",
  env: ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"],
  note: "Безкоштовний ключ на developer.ebay.com. Параметри: --q=запит (або перші --n=3 моделей відеокарт), --condition=used|new|any, --limit=20, --marketplace=EBAY_US",
  async run(ctx): Promise<LabListing[]> {
    const id = ctx.env.EBAY_CLIENT_ID!;
    const secret = ctx.env.EBAY_CLIENT_SECRET!;
    const basic = Buffer.from(`${id}:${secret}`).toString("base64");
    const tokenRes = await ctx.http.post(
      "https://api.ebay.com/identity/v1/oauth2/token",
      "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
      { mode: "api", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" } }
    );
    if (tokenRes.status !== 200) throw new Error(`eBay не видав токен (${tokenRes.status}): перевірте ключі`);
    const token = (JSON.parse(tokenRes.text) as { access_token?: string }).access_token;
    if (!token) throw new Error("eBay: у відповіді немає access_token");

    const queries = ctx.args.q ? [ctx.args.q] : MODELS.filter((m) => m.category === "gpu").slice(0, Number(ctx.args.n) || 3).map((m) => m.name.replace(/\d+\s*GB$/i, "").trim());
    const wanted = ctx.args.condition ?? "used";
    const filter = ["deliveryCountry:UA", wanted === "used" ? "conditions:{USED}" : wanted === "new" ? "conditions:{NEW}" : ""].filter(Boolean).join(",");
    const limit = Math.min(50, Number(ctx.args.limit) || 20);
    const out: LabListing[] = [];

    for (const q of queries) {
      const url = `https://api.ebay.com/buy/browse/v1/item_summary/search?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(filter)}&limit=${limit}`;
      const res = await ctx.http.get(url, { mode: "api", headers: { Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": ctx.args.marketplace ?? "EBAY_US" } });
      if (res.status !== 200) throw new Error(`eBay пошук «${q}» відповів ${res.status}`);
      const items = (JSON.parse(res.text) as { itemSummaries?: Summary[] }).itemSummaries ?? [];
      ctx.log(`eBay «${q}»: ${items.length}`);
      for (const it of items) {
        const price = Number(it.price?.value);
        if (!it.itemId || !it.title || !Number.isFinite(price) || price <= 0 || !it.price?.currency) continue;
        const created = Date.parse(it.itemCreationDate ?? "");
        out.push(
          finalize({
            source: "ebay",
            sourceId: it.itemId,
            title: it.title,
            price,
            currency: it.price.currency,
            condition: cond(it.condition),
            location: it.itemLocation?.country ?? null,
            shipsToUA: true,
            url: it.itemWebUrl ?? null,
            postedAt: Number.isFinite(created) ? created : null,
          })
        );
      }
    }
    return out;
  },
};
