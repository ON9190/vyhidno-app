import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, makeUser } from "./helpers";
import { ingestRaw } from "@/lib/ingest";
import { addWish, deleteWish, listWishes } from "@/lib/wishes";
import { deliverDue, setPushSender, saveSubscription, listNotifications } from "@/lib/notify";
import { feed } from "@/lib/listings";
import { PLAN } from "@/lib/plan";
import type { RawListing } from "@/lib/sources/types";
import { db, DAY, HOUR } from "@/lib/db";

let n = 0;
const raw = (title: string, price: number, at: number, extra: Partial<RawListing> = {}): RawListing => ({
  sourceId: `t${++n}`,
  title,
  price,
  condition: "used",
  region: "lvivska",
  city: "Львів",
  sellerSince: at - 800 * DAY,
  sellerListings: 10,
  url: null,
  postedAt: at,
  ...extra,
});

function history(at: number) {
  const out: RawListing[] = [];
  for (let i = 0; i < 20; i++) out.push(raw("MSI RTX 3060 12GB", 8800 + (i % 5) * 50, at - (i + 1) * DAY));
  ingestRaw("test", out, at);
}

describe("конвеєр: оголошення → оцінка → бажання → сповіщення", () => {
  const at = Date.now();
  beforeEach(() => freshDb());

  it("оцінює нове оголошення відносно історії", () => {
    history(at);
    ingestRaw("test", [raw("Palit RTX 3060 12 гб", 7400, at)], at);
    const l = db().prepare("SELECT * FROM listings WHERE price = 7400").get() as { flag: string; median_at_post: number };
    expect(l.flag).toBe("deal");
    expect(l.median_at_post).toBeGreaterThan(8800);
  });

  it("не дублює оголошення з тим самим source_id", () => {
    const r = raw("RTX 3060", 9000, at);
    expect(ingestRaw("test", [r, r], at).inserted).toBe(1);
  });

  it("відкидає некоректні ціни і регіони", () => {
    expect(ingestRaw("test", [raw("RTX 3060", -5, at), raw("RTX 3060", 9000, at, { region: "moon" })], at).inserted).toBe(0);
  });

  it("Pro отримує сповіщення одразу, безкоштовний — із затримкою", async () => {
    history(at);
    const free = await makeUser("free@test.ua");
    const pro = await makeUser("pro@test.ua", true);
    expect(addWish(free, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" }).ok).toBe(true);
    expect(addWish(pro, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" }).ok).toBe(true);
    ingestRaw("test", [raw("RTX 3060 12GB", 7500, at)], at);

    const sent: string[] = [];
    setPushSender(async (_s, payload) => (sent.push(payload), { statusCode: 201 }));
    saveSubscription(pro.id, { endpoint: "https://push.example/pro", p256dh: "BAAAAAAAAAAAAAAAAAAA", auth: "AAAAAAAAAAAA" });
    saveSubscription(free.id, { endpoint: "https://push.example/free", p256dh: "BAAAAAAAAAAAAAAAAAAA", auth: "AAAAAAAAAAAA" });

    let r = await deliverDue(at);
    expect(r.delivered).toBe(1);
    expect(listNotifications(pro.id)).toHaveLength(1);
    expect(listNotifications(free.id)).toHaveLength(0);
    expect(JSON.parse(sent[0]).url).toMatch(/^\/l\/\d+$/);

    r = await deliverDue(at + PLAN.free.notifyDelayMs + 1000);
    expect(listNotifications(free.id)).toHaveLength(1);
  });

  it("не сповіщає про дорожчі за ліміт і підозрілі оголошення", async () => {
    history(at);
    const u = await makeUser(undefined, true);
    addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    ingestRaw("test", [raw("RTX 3060", 8500, at), raw("RTX 3060", 3000, at)], at);
    await deliverDue(at);
    expect(listNotifications(u.id)).toHaveLength(0);
  });

  it("не надсилає більше 5 push на добу", async () => {
    history(at);
    const u = await makeUser(undefined, true);
    addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    saveSubscription(u.id, { endpoint: "https://push.example/x", p256dh: "BAAAAAAAAAAAAAAAAAAA", auth: "AAAAAAAAAAAA" });
    setPushSender(async () => ({ statusCode: 201 }));
    ingestRaw(
      "test",
      Array.from({ length: 8 }, (_, i) => raw("RTX 3060", 7000 + i * 10, at)),
      at
    );
    const r = await deliverDue(at);
    expect(r.delivered).toBe(8);
    expect(r.pushed).toBe(PLAN.maxPushPerDay);
  });

  it("видаляє відкликану push-підписку (410)", async () => {
    history(at);
    const u = await makeUser(undefined, true);
    addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    saveSubscription(u.id, { endpoint: "https://push.example/gone", p256dh: "BAAAAAAAAAAAAAAAAAAA", auth: "AAAAAAAAAAAA" });
    setPushSender(async () => {
      throw Object.assign(new Error("gone"), { statusCode: 410 });
    });
    ingestRaw("test", [raw("RTX 3060", 7000, at)], at);
    await deliverDue(at);
    expect(db().prepare("SELECT COUNT(*) n FROM push_subscriptions").get()).toEqual({ n: 0 });
  });

  it("ліміт бажань безкоштовного плану і заборона дублікатів", async () => {
    const u = await makeUser();
    expect(addWish(u, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" }).ok).toBe(true);
    expect(addWish(u, { modelId: "rtx-3060", maxPrice: 7000, condition: "any", region: "all" })).toEqual({ ok: false, code: "duplicate" });
    addWish(u, { modelId: "rx-6600", maxPrice: 5000, condition: "any", region: "all" });
    addWish(u, { modelId: "rtx-4060", maxPrice: 9000, condition: "any", region: "all" });
    expect(addWish(u, { modelId: "rtx-3070", maxPrice: 9000, condition: "any", region: "all" })).toEqual({ ok: false, code: "limit" });
  });

  it("не можна видалити чуже бажання (IDOR)", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const r = addWish(a, { modelId: "rtx-3060", maxPrice: 8000, condition: "any", region: "all" });
    if (!r.ok) throw new Error();
    expect(deleteWish(b.id, r.wish.id)).toBe(false);
    expect(listWishes(a.id)).toHaveLength(1);
    expect(deleteWish(a.id, r.wish.id)).toBe(true);
  });

  it("стрічка ховає свіжі знахідки для безкоштовного плану", () => {
    history(at);
    ingestRaw("test", [raw("RTX 3060", 7400, at - 10 * 60_000), raw("RTX 3060", 7300, at - 2 * HOUR)], at);
    expect(feed({ visibleBefore: at - PLAN.free.feedDelayMs }).items.map((l) => l.price)).toEqual([7300]);
    expect(feed({ visibleBefore: at }).items).toHaveLength(2);
  });

  it("пошук у стрічці безпечний до спецсимволів SQL LIKE", () => {
    history(at);
    ingestRaw("test", [raw("RTX 3060 100%_off", 7400, at - 2 * HOUR)], at);
    expect(feed({ visibleBefore: at, q: "100%_" }).items).toHaveLength(1);
    expect(feed({ visibleBefore: at, q: "x%y" }).items).toHaveLength(0);
    expect(feed({ visibleBefore: at, q: "'; DROP TABLE listings; --" }).items).toHaveLength(0);
    expect(feed({ visibleBefore: at }).total).toBeGreaterThan(0);
  });
});
