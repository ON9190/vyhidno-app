import Link from "next/link";
import { GuestNudge } from "@/components/GuestNudge";
import { googleEnabled } from "@/lib/google";
import { LogoMark } from "@/components/Icon";
import { currentUser } from "@/lib/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { currentTheme } from "@/lib/theme";
import "./site.css";

/** Оболонка лендінгу: власна шапка й футер, без бічного меню застосунку. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const theme = await currentTheme();
  return (
    <div className="site">
      <header className="site-nav">
        <div className="wrap site-nav-in">
          <Link href="/" className="brand" aria-label="Вигідно — на головну">
            <LogoMark /> <span>Вигідно</span>
          </Link>
          <nav className="site-links" aria-label="Розділи сайту">
            <Link href="/znakhidky">Знахідки</Link>
            <Link href="/ceny">Ціни</Link>
            <Link href="/pro">Pro</Link>
          </nav>
          <ThemeToggle initial={theme} />
          {user ? (
            <Link href="/znakhidky" className="btn primary sm">
              Відкрити знахідки
            </Link>
          ) : (
            <div className="site-auth">
              <Link href="/vkhid" className="site-login">
                Увійти
              </Link>
              <Link href="/reiestratsiia" className="btn primary sm">
                Створити акаунт
              </Link>
            </div>
          )}
        </div>
      </header>
      {!user ? <GuestNudge googleOn={googleEnabled()} /> : null}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
