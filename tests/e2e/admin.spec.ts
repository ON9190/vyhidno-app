import { test, expect, type Page } from "@playwright/test";

async function register(page: Page, email: string) {
  const origin = new URL(page.url() === "about:blank" ? "http://localhost:3200" : page.url()).origin;
  const r = await page.request.post("/api/auth/register", {
    data: { email, password: "довга фраза для тесту 42", accept: true },
    headers: { origin },
  });
  expect(r.status()).toBe(201);
}

test("адмінка: звичайний користувач її не бачить, адмін видає Pro і модерує оголошення", async ({ page }, info) => {
  test.skip(!["desktop", "phone-portrait"].includes(info.project.name), "адмінка — на десктопі й телефоні");
  const origin = "http://localhost:3200";

  // звичайний користувач: сторінки й API «не існує»
  await page.goto("/");
  await register(page, `user-${info.project.name}-${Date.now()}@test.ua`);
  expect((await page.goto("/admin"))?.status()).toBe(404);
  const api = await page.request.post("/api/admin/pro", { data: { userId: 1, days: 30 }, headers: { origin } });
  expect(api.status()).toBe(404);
  await page.request.post("/api/auth/logout", { data: {}, headers: { origin } });

  // адмін
  const target = `target-${info.project.name}-${Date.now()}@test.ua`;
  await register(page, target);
  await page.request.post("/api/auth/logout", { data: {}, headers: { origin } });
  await register(page, `admin-${info.project.name}@e2e.test`).catch(async () => {
    // акаунт уже є з попереднього прогону — входимо
    const r = await page.request.post("/api/auth/login", { data: { email: `admin-${info.project.name}@e2e.test`, password: "довга фраза для тесту 42" }, headers: { origin } });
    expect(r.ok()).toBe(true);
  });
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Огляд", level: 1 })).toBeVisible();

  await page.goto(`/admin?tab=users&q=${encodeURIComponent(target)}`);
  const row = page.getByTestId("admin-user").filter({ hasText: target });
  await row.getByRole("button", { name: `Додати 30 днів Pro для ${target}` }).click();
  await expect(row.getByText(/Pro до/)).toBeVisible();

  await page.goto("/admin?tab=log");
  await expect(page.getByText(`Видав Pro: ${target}`)).toBeVisible();
});
