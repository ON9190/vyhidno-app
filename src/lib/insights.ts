import { db, now, DAY } from "./db";
import { getModel } from "./catalog";
import { marketMedian, type Listing } from "./listings";

/** Справжні цифри з бази для лендінгу і сторінки Pro — нічого не вигадуємо. */
export function marketStats(at = now()) {
  const d = db()
    .prepare("SELECT COUNT(*) n, AVG(median_at_post - price) s FROM listings WHERE flag = 'deal' AND posted_at >= ?")
    .get(at - 30 * DAY) as { n: number; s: number | null };
  const all = db().prepare("SELECT COUNT(*) n FROM listings WHERE posted_at >= ?").get(at - 90 * DAY) as { n: number };
  return { deals30: d.n, avgSaving: Math.round((d.s ?? 0) / 10) * 10, listings90: all.n };
}

/** Найвигідніші активні знахідки, які вже видно в безкоштовній стрічці. */
export function topDeals(visibleBefore: number, limit = 3): Listing[] {
  return db()
    .prepare(
      `SELECT * FROM listings WHERE gone_at IS NULL AND flag = 'deal' AND posted_at <= ? AND posted_at >= ?
       ORDER BY (median_at_post - price) DESC LIMIT ?`
    )
    .all(visibleBefore, now() - 7 * DAY, limit) as Listing[];
}

/** Медіани б/у для кількох моделей — плитки «ціни сьогодні». */
export function medians(ids: string[], at = now()) {
  return ids
    .map((id) => ({ m: getModel(id), med: marketMedian(id, "used", at).median }))
    .filter((x): x is { m: NonNullable<typeof x.m>; med: number } => !!x.m && x.med != null)
    .map(({ m, med }) => ({ id: m.id, name: m.name, median: med }));
}
