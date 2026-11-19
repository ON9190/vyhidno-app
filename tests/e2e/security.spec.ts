import { test, expect } from "@playwright/test";

test.describe("безпека HTTP", () => {
  test.beforeEach(async ({ page }, info) => {
    void page;
    test.skip(info.project.name !== "desktop", "один раз");
  });

  test("заголовки безпеки і CSP з nonce", async ({ request }) => {
    const r = await request.get("/");
    const h = r.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["x-powered-by"]).toBeUndefined();
    const csp = h["content-security-policy"];
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    const html = await r.text();
    const nonce = csp.match(/nonce-([^']+)/)![1];
    const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const attrs of scripts) expect(attrs).toContain(`nonce="${nonce}"`);
  });

  test("CSRF: чужий або відсутній Origin → 403", async ({ request }) => {
    for (const headers of [{}, { origin: "https://evil.example" }] as Record<string, string>[]) {
      const r = await request.post("/api/auth/login", { data: { email: "a@b.ua", password: "x" }, headers });
      expect(r.status()).toBe(403);
    }
  });

  test("API без сесії → 401, некоректні дані → 422", async ({ request, baseURL }) => {
    const origin = baseURL!;
    expect((await request.post("/api/wishes", { data: { modelId: "rtx-3060", maxPrice: 1 }, headers: { origin } })).status()).toBe(401);
    expect((await request.post("/api/build", { data: {}, headers: { origin } })).status()).toBe(401);
    expect((await request.post("/api/auth/register", { data: { email: "bad", password: "1" }, headers: { origin } })).status()).toBe(422);
  });

  test("перебір паролів обмежується (429)", async ({ request, baseURL }) => {
    const origin = baseURL!;
    let last = 0;
    for (let i = 0; i < 10; i++) last = (await request.post("/api/auth/login", { data: { email: "victim@test.ua", password: `guess${i}` }, headers: { origin } })).status();
    expect(last).toBe(429);
  });

  test("відображений XSS у пошуку не виконується", async ({ page }) => {
    let fired = false;
    page.on("dialog", (d) => ((fired = true), d.dismiss()));
    await page.goto(`/znakhidky?q=${encodeURIComponent('"><script>alert(1)</script><img src=x onerror=alert(2)>')}`);
    await page.waitForTimeout(500);
    expect(fired).toBe(false);
    expect(await page.locator("img[src=x]").count()).toBe(0);
  });

  test("відкритий редирект після входу заблоковано", async ({ page }) => {
    await page.goto("/vkhid?next=//evil.example");
    expect(await page.locator("form").count()).toBe(1);
    expect(page.url()).toContain("localhost");
  });

  test("демо-оплата чужого рахунку неможлива", async ({ request, baseURL }) => {
    const r = await request.post("/api/pay/demo-complete", { data: { invoice: "demo_" + "a".repeat(24) }, headers: { origin: baseURL! } });
    expect([401, 404]).toContain(r.status());
  });

  test("вебхук без підпису не приймається (демо: вимкнений)", async ({ request }) => {
    const r = await request.post("/api/pay/webhook", { data: { invoiceId: "x", status: "success" } });
    expect([400, 404]).toContain(r.status());
  });

  test("PWA: маніфест, service worker, офлайн-сторінка", async ({ request }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.display).toBe("standalone");
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    expect((await request.get("/sw.js")).status()).toBe(200);
    expect((await request.get("/offline.html")).status()).toBe(200);
    expect((await request.get("/icons/icon-512.png")).status()).toBe(200);
  });

  test("SEO: sitemap і robots", async ({ request }) => {
    expect(await (await request.get("/sitemap.xml")).text()).toContain("/ceny/rtx-3060");
    expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /api/");
  });
});
