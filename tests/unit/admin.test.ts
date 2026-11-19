import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, makeUser } from "./helpers";
import { isAdmin, setPro, setListingHidden, listingsForReview, recentLog, overview } from "@/lib/admin";
import { getUserById, isPro } from "@/lib/auth";
import { db, now, DAY } from "@/lib/db";
import { feed } from "@/lib/listings";

function addListing(sourceId: string) {
  const at = now();
  return Number(
    db()
      .prepare(
        `INSERT INTO listings (source, source_id, model_id, title, price, condition, region, city, posted_at, median_at_post, discount_pct, flag)
         VALUES ('demo', ?, 'rtx-3060', 'RTX 3060', 5000, 'used', 'kyiv', 'Київ', ?, 9000, 44, 'suspicious')`
      )
      .run(sourceId, at - 2 * 60 * 60_000).lastInsertRowid
  );
}

describe("адмінка", () => {
  beforeEach(() => {
    freshDb();
    process.env.ADMIN_EMAILS = " Boss@Test.ua , other@test.ua";
  });

  it("адмін лише за ADMIN_EMAILS, без урахування регістру й пробілів", async () => {
    expect(isAdmin({ email: "boss@test.ua" })).toBe(true);
    expect(isAdmin({ email: "OTHER@test.ua" })).toBe(true);
    expect(isAdmin({ email: "user@test.ua" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
    process.env.ADMIN_EMAILS = "";
    expect(isAdmin({ email: "boss@test.ua" })).toBe(false);
  });

  it("видає, продовжує і знімає Pro, записує в журнал", async () => {
    const u = await makeUser();
    const admin = { email: "boss@test.ua" };
    setPro(admin, u.id, 30);
    const first = getUserById(u.id)!.pro_until;
    expect(isPro(getUserById(u.id))).toBe(true);
    expect(first - now()).toBeGreaterThan(29 * DAY);
    setPro(admin, u.id, 30); // продовжує від поточного кінця
    expect(getUserById(u.id)!.pro_until - first).toBeGreaterThanOrEqual(30 * DAY - 1000);
    setPro(admin, u.id, 0);
    expect(isPro(getUserById(u.id))).toBe(false);
    expect(recentLog().map((e) => e.action)).toEqual(["pro_revoke", "pro_grant", "pro_grant"]);
    expect(setPro(admin, 99999, 30).ok).toBe(false);
  });

  it("приховане оголошення зникає зі стрічки, не повертається при повторному імпорті і відновлюється", async () => {
    const id = addListing("abc");
    const admin = { email: "boss@test.ua" };
    const inFeed = () => feed({ visibleBefore: now(), limit: 50 }).items.some((l) => l.id === id);
    expect(inFeed()).toBe(true);
    expect(setListingHidden(admin, id, true)).toBe(true);
    expect(inFeed()).toBe(false);
    expect(listingsForReview("hidden").map((l) => l.id)).toEqual([id]);
    // воркер імпортує те саме оголошення ще раз: INSERT OR IGNORE за (source, source_id) — дубля немає
    db().prepare("INSERT OR IGNORE INTO listings (source, source_id, title, price, condition, region, city, posted_at) VALUES ('demo', 'abc', 'x', 1, 'used', 'kyiv', 'Київ', ?)").run(now());
    expect((db().prepare("SELECT COUNT(*) n FROM listings").get() as { n: number }).n).toBe(1);
    expect(setListingHidden(admin, id, false)).toBe(true);
    expect(inFeed()).toBe(true);
    expect(setListingHidden(admin, 424242, true)).toBe(false);
  });

  it("огляд рахує користувачів і Pro", async () => {
    await makeUser();
    await makeUser(undefined, true);
    const o = overview();
    expect(o.users).toBe(2);
    expect(o.pro).toBe(1);
  });
});
