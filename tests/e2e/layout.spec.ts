import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGES = ["/znakhidky", "/ceny", "/ceny/rtx-3060", "/zbirka", "/pro", "/vkhid", "/reiestratsiia", "/bazhannia", "/profil", "/umovy", "/__deal__"];

async function resolve(page: Page, path: string) {
  if (path !== "/__deal__") return path;
  await page.goto("/znakhidky");
  const href = await page.locator('[data-testid="deal-card"] a').first().getAttribute("href");
  return href!;
}

async function checkPage(page: Page) {
    // 1. Немає горизонтальної прокрутки
  // порівнюємо з шириною екрана пристрою: мобільний браузер «приховує» переповнення, зменшуючи масштаб
  const vw = page.viewportSize()!.width;
  const overflow = await page.evaluate((w) => document.documentElement.scrollWidth - w, vw);
  expect(overflow, "горизонтальна прокрутка").toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.innerWidth), "масштаб сторінки").toBe(vw);

  // 2. Навігація видима (нижня панель, рейка або бічна панель)
  const navVisible = await page.evaluate(() =>
    [...document.querySelectorAll(".tabbar, .sidebar")].some((el) => {
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).display !== "none" && r.width > 0 && r.height > 0;
    })
  );
  expect(navVisible, "навігація").toBe(true);

  // 3. Контент не перекривається навігацією: заголовок h1 повністю у видимій зоні
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  const h1 = page.locator("h1").first();
  await expect(h1).toBeVisible();
  const covered = await h1.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + Math.min(20, r.width / 2),
      y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return !(top === el || el.contains(top));
  });
  expect(covered, "h1 перекрито").toBe(false);

  // 4. Зони натискання ≥ 40 px для кнопок, полів і навігації
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, .btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, .navlink, .chip, .iconbtn")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.opacity !== "0";
      })
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.height < 40 || r.width < 40;
      })
      .map((el) => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`)
  );
  expect(small, "замалі елементи").toEqual([]);

  // 5. Текст не обрізається поза картками
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll(".card, .deal, .plan, .wish")]
      .filter((c) => c.scrollWidth > c.clientWidth + 2)
      .map((c) => c.className)
  );
  expect(clipped, "вміст виходить за картку").toEqual([]);

  // 6. Доступність (axe): без серйозних і критичних порушень
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const bad = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(bad, "axe").toEqual([]);

}

for (const p of PAGES) {
  test(`макет ${p}`, async ({ page }, info) => {
    const path = await resolve(page, p);
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await page.waitForLoadState("networkidle");

    await checkPage(page);
    await page.screenshot({ path: `test-results/screens/${info.project.name}${path.replace(/[/?=&]/g, "_") || "_home"}.png`, fullPage: false });
  });
}

test("клавіатура: перехід до змісту і видимий фокус", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "клавіатурна навігація — для настільних");
  await page.goto("/znakhidky");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement!);
    return { outline: cs.outlineStyle, shadow: cs.boxShadow };
  });
  expect(ring.outline !== "none" || ring.shadow !== "none", "видимий фокус").toBe(true);
});

test("макет для користувача з даними: бажання, збірка, профіль, сповіщення", async ({ page, baseURL }, info) => {
  const origin = baseURL!;
  const r = await page.request.post("/api/auth/register", {
    data: { email: `lay-${info.project.name}-${Date.now()}@test.ua`, password: "довга фраза для макета", accept: true },
    headers: { origin },
  });
  expect(r.status()).toBe(201);
  for (const [modelId, maxPrice] of [["rtx-3060", 9000], ["rx-6600", 7000], ["ram-16-ddr4", 1200]] as const)
    expect((await page.request.post("/api/wishes", { data: { modelId, maxPrice, condition: "any", region: "all" }, headers: { origin } })).status()).toBe(201);
  for (const path of ["/bazhannia", "/profil", "/spovishchennia"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await checkPage(page);
    await page.screenshot({ path: `test-results/screens/${info.project.name}_user${path.replace(/\//g, "_")}.png` });
  }
  await page.goto("/zbirka");
  await page.getByRole("button", { name: "Підібрати збірку" }).click();
  await expect(page.getByTestId("build-total")).toBeVisible();
  await page.waitForTimeout(1000); // плавна прокрутка до результату
  await checkPage(page);
  await page.screenshot({ path: `test-results/screens/${info.project.name}_user_zbirka.png`, fullPage: true });
});
