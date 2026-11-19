import { z } from "zod";
import { db, now, DAY } from "./db";
import { getModel, REGION_IDS, MODEL_BY_ID } from "./catalog";
import { PLAN } from "./plan";
import { isPro, type User } from "./auth";
import { uah } from "./format";
import type { Listing } from "./listings";

export interface Wish {
  id: number;
  user_id: number;
  model_id: string;
  max_price: number;
  condition: "any" | "used" | "new";
  region: string;
  created_at: number;
}

export const wishSchema = z.object({
  modelId: z.string().refine((v) => MODEL_BY_ID.has(v), "Оберіть модель зі списку."),
  maxPrice: z.coerce.number().int("Ціна — ціле число.").min(100, "Мінімальна ціна — 100 ₴.").max(500_000, "Максимальна ціна — 500 000 ₴."),
  condition: z.enum(["any", "used", "new"]).default("any"),
  region: z.string().refine((v) => v === "all" || REGION_IDS.has(v), "Невідомий регіон.").default("all"),
});
export type WishInput = z.infer<typeof wishSchema>;

export function listWishes(userId: number): (Wish & { matches: number; best: number | null })[] {
  return db()
    .prepare(
      `SELECT w.*,
         (SELECT COUNT(*) FROM listings l WHERE l.model_id = w.model_id AND l.gone_at IS NULL AND l.posted_at >= @since
            AND l.price <= w.max_price AND l.flag != 'suspicious'
            AND (w.condition = 'any' OR l.condition = w.condition) AND (w.region = 'all' OR l.region = w.region)) AS matches,
         (SELECT MIN(price) FROM listings l WHERE l.model_id = w.model_id AND l.gone_at IS NULL AND l.posted_at >= @since
            AND l.flag != 'suspicious'
            AND (w.condition = 'any' OR l.condition = w.condition) AND (w.region = 'all' OR l.region = w.region)) AS best
       FROM wishes w WHERE w.user_id = @uid ORDER BY w.created_at DESC`
    )
    .all({ uid: userId, since: now() - 7 * DAY }) as (Wish & { matches: number; best: number | null })[];
}

/**
 * Оголошення, що підходять під бажання (ті самі умови, що й лічильник у listWishes), від найдешевшого.
 * visibleBefore — затримка безкоштовного плану: свіжіші оголошення лише рахуємо (hidden), але не показуємо.
 */
export function wishMatches(userId: number, wishId: number, visibleBefore: number, limit = 60) {
  const w = db().prepare("SELECT * FROM wishes WHERE id = ? AND user_id = ?").get(wishId, userId) as Wish | undefined;
  if (!w) return null; // чуже або неіснуюче бажання — як «не знайдено»
  const where = `model_id = @model AND gone_at IS NULL AND posted_at >= @since AND price <= @max AND flag != 'suspicious'
    AND (@cond = 'any' OR condition = @cond) AND (@region = 'all' OR region = @region)`;
  const p = { model: w.model_id, since: now() - 7 * DAY, max: w.max_price, cond: w.condition, region: w.region, vb: visibleBefore, limit };
  const items = db().prepare(`SELECT * FROM listings WHERE ${where} AND posted_at <= @vb ORDER BY price ASC, posted_at DESC LIMIT @limit`).all(p) as Listing[];
  const hidden = (db().prepare(`SELECT COUNT(*) n FROM listings WHERE ${where} AND posted_at > @vb`).get(p) as { n: number }).n;
  return { wish: w, items, hidden };
}

export function countWishes(userId: number) {
  return (db().prepare("SELECT COUNT(*) n FROM wishes WHERE user_id = ?").get(userId) as { n: number }).n;
}

export type AddWishResult = { ok: true; wish: Wish } | { ok: false; code: "limit" | "duplicate" };

export function addWish(user: User, input: WishInput): AddWishResult {
  const limit = isPro(user) ? PLAN.pro.wishes : PLAN.free.wishes;
  if (countWishes(user.id) >= limit) return { ok: false, code: "limit" };
  const dup = db()
    .prepare("SELECT id FROM wishes WHERE user_id = ? AND model_id = ? AND condition = ? AND region = ?")
    .get(user.id, input.modelId, input.condition, input.region);
  if (dup) return { ok: false, code: "duplicate" };
  const info = db()
    .prepare("INSERT INTO wishes (user_id, model_id, max_price, condition, region, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(user.id, input.modelId, input.maxPrice, input.condition, input.region, now());
  const wish = db().prepare("SELECT * FROM wishes WHERE id = ?").get(info.lastInsertRowid) as Wish;
  // одразу ставимо в чергу вже наявні збіги
  const existing = db()
    .prepare("SELECT id FROM listings WHERE model_id = ? AND gone_at IS NULL AND posted_at >= ?")
    .all(input.modelId, now() - 2 * DAY) as { id: number }[];
  queueWishMatches(
    existing.map((x) => x.id),
    now(),
    wish.id
  );
  return { ok: true, wish };
}

/** Видаляє лише власне бажання (захист від IDOR через умову user_id). */
export function deleteWish(userId: number, wishId: number): boolean {
  return db().prepare("DELETE FROM wishes WHERE id = ? AND user_id = ?").run(wishId, userId).changes > 0;
}

/**
 * Для нових оголошень знаходить бажання, що збігаються, і створює сповіщення.
 * Pro — доставка одразу; безкоштовний план — із затримкою.
 */
export function queueWishMatches(listingIds: number[], at = now(), onlyWishId?: number) {
  if (!listingIds.length) return 0;
  const getL = db().prepare("SELECT * FROM listings WHERE id = ?");
  const findWishes = db().prepare(
    `SELECT w.*, u.pro_until FROM wishes w JOIN users u ON u.id = w.user_id
     WHERE w.model_id = @model AND w.max_price >= @price
       AND (w.condition = 'any' OR w.condition = @condition)
       AND (w.region = 'all' OR w.region = @region)
       ${onlyWishId ? "AND w.id = @wishId" : ""}`
  );
  const ins = db().prepare(
    `INSERT OR IGNORE INTO notifications (user_id, listing_id, wish_id, title, body, created_at, deliver_after)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  let n = 0;
  db().transaction(() => {
    for (const id of listingIds) {
      const l = getL.get(id) as { id: number; model_id: string | null; price: number; condition: string; region: string; city: string; median_at_post: number | null; flag: string; posted_at: number } | undefined;
      if (!l || !l.model_id || l.flag === "suspicious") continue;
      const m = getModel(l.model_id)!;
      for (const w of findWishes.all({ model: l.model_id, price: l.price, condition: l.condition, region: l.region, wishId: onlyWishId }) as (Wish & { pro_until: number })[]) {
        const pro = isPro({ pro_until: w.pro_until }, at);
        const delay = pro ? PLAN.pro.notifyDelayMs : PLAN.free.notifyDelayMs;
        const saving = l.median_at_post && l.median_at_post > l.price ? ` — на ${uah(l.median_at_post - l.price)} дешевше ринку` : "";
        const title = `Ваше бажання з'явилось: ${m.name}`;
        const body = `${uah(l.price)}${saving}. ${l.city}.`;
        n += ins.run(w.user_id, l.id, w.id, title, body, at, Math.max(at, l.posted_at) + delay).changes;
      }
    }
  })();
  return n;
}
