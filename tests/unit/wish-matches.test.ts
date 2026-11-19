import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, makeUser } from "./helpers";
import { addWish, wishMatches } from "@/lib/wishes";
import { db, now } from "@/lib/db";

function listing(sourceId: string, price: number, minutesAgo: number, flag = "deal") {
  db()
    .prepare(
      `INSERT INTO listings (source, source_id, model_id, title, price, condition, region, city, posted_at, median_at_post, discount_pct, flag)
       VALUES ('demo', ?, 'rtx-3060', 'RTX 3060', ?, 'used', 'kyiv', 'Київ', ?, 9000, 20, ?)`
    )
    .run(sourceId, price, now() - minutesAgo * 60_000, flag);
}

describe("збіги з бажанням", () => {
  beforeEach(() => freshDb());

  it("показує лише свої збіги, від найдешевшого, без підозрілих і дорожчих", async () => {
    const u = await makeUser();
    const other = await makeUser();
    const r = addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    if (!r.ok) throw new Error("wish");
    listing("a", 7500, 120);
    listing("b", 6000, 180);
    listing("c", 9000, 120); // дорожче за бажання
    listing("d", 3000, 120, "suspicious");
    const m = wishMatches(u.id, r.wish.id, now())!;
    expect(m.items.map((l) => l.price)).toEqual([6000, 7500]);
    expect(wishMatches(other.id, r.wish.id, now())).toBeNull();
  });

  it("свіжі збіги безкоштовного плану лише рахує", async () => {
    const u = await makeUser();
    const r = addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    if (!r.ok) throw new Error("wish");
    listing("old", 7000, 120);
    listing("fresh", 6500, 10);
    const m = wishMatches(u.id, r.wish.id, now() - 60 * 60_000)!;
    expect(m.items.map((l) => l.source_id)).toEqual(["old"]);
    expect(m.hidden).toBe(1);
  });
});
