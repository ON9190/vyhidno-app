import { test, expect } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("повний сценарій: реєстрація → бажання → збірка → Pro → вихід/вхід", async ({ page }, info) => {
  test.skip(!["phone-portrait", "desktop", "phone-landscape"].includes(info.project.name), "сценарій — на ключових екранах");
  const email = `e2e-${info.project.name}-${Date.now()}@test.ua`;
  const pass = "довга фраза для тесту 42";

  // Реєстрація: валідація і успіх
  await page.goto("/reiestratsiia?next=/bazhannia");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Створити акаунт" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await page.getByLabel("Пароль", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Показати пароль" }).click();
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Створити акаунт" }).click();
  await expect(page).toHaveURL(/^[^?]*\/bazhannia$/);
  await expect(page.getByRole("heading", { name: "Бажання", level: 1 })).toBeVisible();

  // Бажання: додати, побачити, ліміт
  const form = page.getByTestId("wish-form");
  for (const [cat, model, price] of [
    ["gpu", "rtx-3060", "8000"],
    ["gpu", "rx-6600", "5500"],
    ["cpu", "ryzen-5-5600", "3200"],
  ]) {
    await form.getByLabel("Категорія").selectOption(cat);
    await form.getByLabel("Модель").selectOption(model);
    await form.getByLabel("Максимальна ціна").fill(price);
    await form.getByRole("button", { name: "Додати бажання" }).click();
    await expect(page.getByRole("status")).toContainText("Бажання додано");
  }
  await expect(page.getByTestId("wish-list").locator("li")).toHaveCount(3);
  await expect(page.getByTestId("wish-usage")).toHaveText("3 з 3");
  await expect(page.getByRole("link", { name: "Перейти на Pro" }).first()).toBeVisible();

  // Видалення з підтвердженням
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Видалити бажання Ryzen 5 5600/ }).click();
  await expect(page.getByTestId("wish-list").locator("li")).toHaveCount(2);

  // Збірка: перша безкоштовна, друга — ліміт
  await page.goto("/zbirka");
  await page.getByRole("button", { name: "20 000 ₴" }).click();
  await page.getByRole("button", { name: "Підібрати збірку" }).click();
  await expect(page.getByTestId("build-total")).toBeVisible();
  await expect(page.getByTestId("build-result").locator(".part")).toHaveCount(6);
  await page.getByRole("button", { name: "Підібрати збірку" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Безкоштовний підбір");

  // Pro: тестова оплата
  await page.goto("/pro");
  await page.getByTestId("checkout-month").click();
  await expect(page).toHaveURL(/\/pro\/oplata\?invoice=demo_/);
  await page.getByTestId("demo-pay").click();
  await expect(page).toHaveURL(/\/pro\?paid=1/);
  await expect(page.getByTestId("pro-status")).toContainText("Pro активний");

  // Pro знімає ліміт збірок
  await page.goto("/zbirka");
  await page.getByRole("button", { name: "Підібрати збірку" }).click();
  await expect(page.getByTestId("build-total")).toBeVisible();

  // Вихід і вхід
  await page.goto("/profil");
  await expect(page.getByTestId("profile-email")).toHaveText(email);
  await page.getByTestId("logout").click();
  await expect(page.getByRole("link", { name: "Увійти" })).toBeVisible();
  await page.goto("/vkhid?next=/profil");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("неправильний пароль");
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Неправильний email або пароль");
  await page.getByLabel("Пароль", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page).toHaveURL(/^[^?]*\/profil$/);

  // Видалення акаунта
  await page.getByRole("button", { name: "Видалити акаунт" }).click();
  const del = page.getByRole("button", { name: "Видалити назавжди" });
  await expect(del).toBeDisabled();
  await page.getByLabel("Введіть слово ВИДАЛИТИ").fill("видалити");
  await del.click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/vkhid");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
});

test("фільтри стрічки: категорія, пошук, регіон", async ({ page }, info) => {
  test.skip(!["phone-portrait", "desktop"].includes(info.project.name));
  await page.goto("/znakhidky");
  await page.getByRole("link", { name: "Процесори" }).click();
  await expect(page).toHaveURL(/cat=cpu/);
  const cards = page.getByTestId("deal-card");
  if (await cards.count()) await expect(cards.first().locator(".thumb")).toHaveText("CPU");
  await page.getByRole("searchbox").fill("неіснуюча модель xyz");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByText("Поки нічого не знайшли")).toBeVisible();
  await page.goto("/znakhidky");
  await page.getByLabel("Регіон").selectOption("lvivska");
  await expect(page).toHaveURL(/region=lvivska/);
});
