import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("головна: гість бачить лендінг, без прокрутки вбік і серйозних порушень доступності", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: /Радар цін/ })).toBeVisible();
  const vw = page.viewportSize()!.width;
  expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, vw)).toBeLessThanOrEqual(1);
  // контраст міряємо після вхідних анімацій (текст плавно з'являється)
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { timeout: 20_000 });
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  // стара адреса лендінгу веде на головну
  await page.goto("/radar");
  await expect(page).toHaveURL(/\/$/);
});

test("головна: хто увійшов — одразу в стрічці", async ({ page }, info) => {
  test.skip(!["desktop", "phone-portrait"].includes(info.project.name));
  await page.goto("/vkhid");
  const r = await page.request.post("/api/auth/register", {
    data: { email: `home-${info.project.name}-${Date.now()}@test.ua`, password: "довга фраза для тесту 42", accept: true },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(r.status()).toBe(201);
  await page.goto("/");
  await expect(page).toHaveURL(/\/znakhidky$/);
});

test("гість: нагадування про реєстрацію після 15 хвилин, «Пізніше» закриває", async ({ page }, info) => {
  test.skip(!["desktop", "phone-portrait"].includes(info.project.name));
  await page.goto("/znakhidky");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.evaluate(() => localStorage.setItem("vyhidno_guest_start", String(Date.now() - 16 * 60_000)));
  await page.goto("/ceny");
  const dlg = page.getByRole("dialog", { name: "Збережіть свої знахідки" });
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: "Пізніше" }).click();
  await expect(dlg).toBeHidden();
  await page.goto("/znakhidky"); // одразу після «Пізніше» не набридає
  await expect(page.getByRole("dialog")).toBeHidden();
});
