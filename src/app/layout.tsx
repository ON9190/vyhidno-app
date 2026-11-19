import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import "./globals.css";
import { NavLinks } from "@/components/Nav";
import { Icon, LogoMark } from "@/components/Icon";
import { currentUser, isPro } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { SwRegister } from "@/components/SwRegister";
import { HideOn } from "@/components/HideOn";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || "http://localhost:3000"),
  title: { default: "Вигідно — радар цін на комп'ютерні деталі", template: "%s · Вигідно" },
  description: "Знаходимо комп'ютерні деталі, дешевші за ринок, і повідомляємо за хвилини. Оцінка чесної ціни, історія цін, підбір збірки під гру.",
  applicationName: "Вигідно",
  appleWebApp: { capable: true, title: "Вигідно", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4F6FA",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const user = await currentUser();
  const unread = user ? unreadCount(user.id) : 0;
  const pro = isPro(user);

  return (
    <html lang="uk">
      <body>
        <a href="#main" className="skip">
          Перейти до змісту
        </a>
        <div className="shell">
          <aside className="sidebar" aria-label="Головне меню">
            <Link href="/" className="brand">
              <LogoMark /> Вигідно
            </Link>
            <nav className="stack-sm" aria-label="Розділи">
              <NavLinks variant="sidebar" />
            </nav>
            <div className="grow" />
            {pro ? (
              <div className="card green small">
                <div className="h3">Pro активний</div>
                <p className="muted tiny">Сповіщення кожні 5 хв</p>
              </div>
            ) : (
              <HideOn paths={["/pro"]}>
                <div className="card navy stack-sm">
                  <div className="h3">Вигідно Pro</div>
                  <p className="muted small">Дізнавайтеся про знахідки першими.</p>
                  <Link href="/pro" className="btn primary sm">
                    Спробувати Pro
                  </Link>
                </div>
              </HideOn>
            )}
          </aside>

          <header className="topbar">
            <Link href="/" className="brand" aria-label="Вигідно — на головну">
              <LogoMark /> <span>Вигідно</span>
            </Link>
            <div className="spacer" />
            {user ? (
              <Link href="/spovishchennia" className="iconbtn" aria-label={unread ? `Сповіщення: ${unread} нових` : "Сповіщення"}>
                <Icon name="bell" />
                {unread ? <span className="dot">{unread > 9 ? "9+" : unread}</span> : null}
              </Link>
            ) : (
              <HideOn paths={["/vkhid", "/reiestratsiia"]}>
                <Link href="/vkhid" className="btn ghost sm">
                  Увійти
                </Link>
              </HideOn>
            )}
          </header>

          <main id="main" className="main" tabIndex={-1}>
            <div className="container">{children}</div>
            <footer className="container footer">
              <span className="copy">© {new Date().getFullYear()} Вигідно</span>
              <Link href="/ceny">Ціни на деталі</Link>
              <Link href="/pro">Pro</Link>
              <Link href="/umovy">Умови</Link>
              <Link href="/pryvatnist">Конфіденційність</Link>
            </footer>
          </main>

          <nav className="tabbar" aria-label="Розділи">
            <NavLinks variant="tabbar" />
          </nav>
        </div>
        <SwRegister nonce={nonce} />
      </body>
    </html>
  );
}
