import { db, now, DAY } from "./db";
import { getModel, MODELS, type Category } from "./catalog";
import { trimmedMedian } from "./stats";

export interface Listing {
  id: number;
  source: string;
  source_id: string;
  model_id: string | null;
  title: string;
  price: number;
  condition: "used" | "new";
  region: string;
  city: string;
  seller_since: number | null;
  seller_listings: number | null;
  url: string | null;
  posted_at: number;
  gone_at: number | null;
  median_at_post: number | null;
  discount_pct: number | null;
  flag: "deal" | "normal" | "high" | "suspicious" | "unknown";
  hidden_at?: number | null;
}

export const savingsOf = (l: Pick<Listing, "median_at_post" | "price">) => (l.median_at_post ? l.median_at_post - l.price : 0);

/** Ринкова медіана моделі за N днів (окремо б/у та нові). */
export function marketMedian(modelId: string, condition: "used" | "new", at = now(), days = 30): { median: number | null; count: number } {
  const rows = db()
    .prepare("SELECT price FROM listings WHERE model_id = ? AND condition = ? AND posted_at BETWEEN ? AND ?")
    .all(modelId, condition, at - days * DAY, at) as { price: number }[];
  return { median: trimmedMedian(rows.map((r) => r.price)), count: rows.length };
}

export interface FeedQuery {
  category?: Category | "all";
  region?: string;
  q?: string;
  visibleBefore: number; // для безкоштовного плану — затримка стрічки
  limit?: number;
  offset?: number;
  includeSuspicious?: boolean;
}

/** Активні знахідки, впорядковані за розміром вигоди в гривнях. */
export function feed(query: FeedQuery): { items: Listing[]; total: number } {
  const where: string[] = ["gone_at IS NULL", "posted_at <= @visibleBefore", "posted_at >= @since"];
  where.push(query.includeSuspicious === false ? "flag = 'deal'" : "flag IN ('deal','suspicious')");
  const params: Record<string, unknown> = { visibleBefore: query.visibleBefore, since: now() - 7 * DAY };
  if (query.category && query.category !== "all") {
    const ids = MODELS.filter((m) => m.category === query.category).map((m) => m.id);
    where.push(`model_id IN (${ids.map((_, i) => `@c${i}`).join(",")})`);
    ids.forEach((id, i) => (params[`c${i}`] = id));
  }
  if (query.region && query.region !== "all") {
    where.push("region = @region");
    params.region = query.region;
  }
  if (query.q) {
    const q = query.q.toLowerCase().trim().slice(0, 60);
    const modelIds = MODELS.filter((m) => m.name.toLowerCase().includes(q) || m.id.includes(q.replace(/\s+/g, "-"))).map((m) => m.id);
    const parts = ["lower(title) LIKE @q ESCAPE '\\'"];
    params.q = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    if (modelIds.length) {
      parts.push(`model_id IN (${modelIds.map((_, i) => `@m${i}`).join(",")})`);
      modelIds.forEach((id, i) => (params[`m${i}`] = id));
    }
    where.push(`(${parts.join(" OR ")})`);
  }
  const sqlWhere = where.join(" AND ");
  const total = (db().prepare(`SELECT COUNT(*) n FROM listings WHERE ${sqlWhere}`).get(params) as { n: number }).n;
  const items = db()
    .prepare(
      `SELECT * FROM listings WHERE ${sqlWhere}
       ORDER BY (flag = 'deal') DESC, (median_at_post - price) DESC, posted_at DESC
       LIMIT @limit OFFSET @offset`
    )
    .all({ ...params, limit: query.limit ?? 24, offset: query.offset ?? 0 }) as Listing[];
  return { items, total };
}

/** Підсумок для першого екрана: скільки знахідок за тиждень і середня знижка від ринку. */
export function feedSummary(visibleBefore: number): { count: number; avgPct: number } {
  const r = db()
    .prepare(
      // ті самі умови, що й у feed(), щоб число збігалося зі стрічкою; середня вигода — лише без підозрілих
      "SELECT COUNT(*) n, AVG(CASE WHEN flag = 'deal' THEN discount_pct END) p FROM listings WHERE gone_at IS NULL AND flag IN ('deal','suspicious') AND posted_at <= ? AND posted_at >= ?"
    )
    .get(visibleBefore, now() - 7 * DAY) as { n: number; p: number | null };
  return { count: r.n, avgPct: Math.round(r.p ?? 0) };
}

/** Скільки свіжих знахідок прихована затримкою безкоштовного плану. */
export function hiddenFreshDeals(visibleBefore: number): number {
  return (
    db()
      .prepare("SELECT COUNT(*) n FROM listings WHERE gone_at IS NULL AND flag = 'deal' AND posted_at > ?")
      .get(visibleBefore) as { n: number }
  ).n;
}

export function getListing(id: number): Listing | null {
  return (db().prepare("SELECT * FROM listings WHERE id = ?").get(id) as Listing) ?? null;
}

/** Денні медіани для графіка. */
export function priceHistory(modelId: string, condition: "used" | "new", days: number, at = now()): { day: number; median: number; count: number }[] {
  const rows = db()
    .prepare("SELECT price, posted_at FROM listings WHERE model_id = ? AND condition = ? AND posted_at BETWEEN ? AND ? ORDER BY posted_at")
    .all(modelId, condition, at - days * DAY, at) as { price: number; posted_at: number }[];
  const byDay = new Map<number, number[]>();
  for (const r of rows) {
    const d = Math.floor(r.posted_at / DAY) * DAY;
    (byDay.get(d) ?? byDay.set(d, []).get(d)!).push(r.price);
  }
  // згладжування: медіана за ковзні 7 днів, щоб графік не «пиляв»
  const daysSorted = [...byDay.keys()].sort((a, b) => a - b);
  return daysSorted.map((d) => {
    const window: number[] = [];
    for (const k of daysSorted) if (k > d - 7 * DAY && k <= d) window.push(...byDay.get(k)!);
    const sorted = window.sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    const med = sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    return { day: d, median: med, count: byDay.get(d)!.length };
  });
}

export function modelSummary(modelId: string, at = now()) {
  const used = marketMedian(modelId, "used", at);
  const fresh = marketMedian(modelId, "new", at);
  const active = (
    db().prepare("SELECT COUNT(*) n FROM listings WHERE model_id = ? AND gone_at IS NULL AND posted_at >= ?").get(modelId, at - 7 * DAY) as { n: number }
  ).n;
  return { model: getModel(modelId)!, used, fresh, active };
}

export function modelDeals(modelId: string, visibleBefore: number, limit = 6): Listing[] {
  return db()
    .prepare(
      `SELECT * FROM listings WHERE model_id = ? AND gone_at IS NULL AND flag = 'deal' AND posted_at <= ? AND posted_at >= ?
       ORDER BY (median_at_post - price) DESC LIMIT ?`
    )
    .all(modelId, visibleBefore, now() - 7 * DAY, limit) as Listing[];
}
