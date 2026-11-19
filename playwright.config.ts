import { defineConfig } from "@playwright/test";

const PORT = 3200;
const exe = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const launch = { executablePath: exe };

/** 6 типів екранів: телефон (книжка/альбом), планшет (книжка/альбом), ноутбук, великий монітор. */
export const VIEWPORTS = {
  "phone-portrait": { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  "phone-landscape": { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
  "small-phone": { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true },
  "tablet-portrait": { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  "tablet-landscape": { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
  "wide-4k": { viewport: { width: 2560, height: 1440 } },
} as const;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, locale: "uk-UA", launchOptions: launch, trace: "off" },
  projects: Object.entries(VIEWPORTS).map(([name, use]) => ({ name, use: { ...use, launchOptions: launch } })),
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_PATH: "data/e2e.db",
      PAYMENTS_PROVIDER: "demo",
      DEMO_MODE: "1",
      INSECURE_COOKIES: "1",
      REGISTER_LIMIT_PER_HOUR: "1000",
      ADMIN_EMAILS: "admin-desktop@e2e.test,admin-phone-portrait@e2e.test",
      VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || "",
    },
  },
});
