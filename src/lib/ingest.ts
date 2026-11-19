import { db, now } from "./db";
import { recognize } from "./recognize";
import { assess } from "./stats";
import { marketMedian } from "./listings";
import type { RawListing, Source } from "./sources/types";
import { REGION_IDS } from "./catalog";
import { queueWishMatches } from "./wishes";

/** Зберігає сирі оголошення: розпізнає модель, оцінює ціну, ставить у чергу сповіщення. */
export function ingestRaw(source: string, raws: RawListing[], at = now()): { inserted: number; deals: number } {
  const insert = db().prepare(
    `INSERT OR IGNORE INTO listings
     (source, source_id, model_id, title, price, condition, region, city, seller_since, seller_listings, url, posted_at, median_at_post, discount_pct, flag)
     VALUES (@source, @sourceId, @modelId, @title, @price, @condition, @region, @city, @sellerSince, @sellerListings, @url, @postedAt, @median, @discount, @flag)`
  );
  let inserted = 0,
    deals = 0;
  const newIds: number[] = [];
  const medCache = new Map<string, number | null>();
  const tx = db().transaction(() => {
    for (const r of raws) {
      if (!Number.isFinite(r.price) || r.price <= 0 || r.price > 2_000_000) continue;
      if (!REGION_IDS.has(r.region)) continue;
      const model = recognize(r.title);
      let a: ReturnType<typeof assess> = { flag: "unknown", median: null, discountPct: null, savings: null };
      if (model) {
        const key = `${model.id}:${r.condition}`;
        if (!medCache.has(key)) medCache.set(key, marketMedian(model.id, r.condition, r.postedAt).median);
        a = assess(r.price, medCache.get(key)!, {
          sellerSinceDays: r.sellerSince ? (r.postedAt - r.sellerSince) / 86_400_000 : null,
          sellerListings: r.sellerListings,
        });
      }
      const info = insert.run({
        source,
        sourceId: r.sourceId,
        modelId: model?.id ?? null,
        title: r.title.slice(0, 200),
        price: Math.round(r.price),
        condition: r.condition,
        region: r.region,
        city: r.city.slice(0, 60),
        sellerSince: r.sellerSince,
        sellerListings: r.sellerListings,
        url: r.url,
        postedAt: r.postedAt,
        median: a.median,
        discount: a.discountPct,
        flag: a.flag,
      });
      if (info.changes) {
        inserted++;
        if (a.flag === "deal") deals++;
        newIds.push(Number(info.lastInsertRowid));
      }
    }
  });
  tx();
  queueWishMatches(newIds, at);
  return { inserted, deals };
}

/** Один цикл воркера для джерела. */
export async function runSource(src: Source, at = now()) {
  const raws = await src.fetchNew(at);
  const res = ingestRaw(src.id, raws, at);
  if (src.fetchGone) {
    const active = db()
      .prepare("SELECT source_id FROM listings WHERE source = ? AND gone_at IS NULL AND posted_at > ?")
      .all(src.id, at - 7 * 86_400_000) as { source_id: string }[];
    const gone = await src.fetchGone(
      active.map((a) => a.source_id),
      at
    );
    const mark = db().prepare("UPDATE listings SET gone_at = ? WHERE source = ? AND source_id = ?");
    db().transaction(() => gone.forEach((id) => mark.run(at, src.id, id)))();
  }
  // Знахідки розбирають швидко; старше 7 днів — вважаємо неактуальними.
  db().prepare("UPDATE listings SET gone_at = ? WHERE gone_at IS NULL AND posted_at < ?").run(at, at - 7 * 86_400_000);
  return res;
}
