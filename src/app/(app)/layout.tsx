import Link from "next/link";
import { GuestNudge } from "@/components/GuestNudge";
import { googleEnabled } from "@/lib/google";
import { NavLinks, AdminNavLink } from "@/components/Nav";
import { Icon, LogoMark } from "@/components/Icon";
import { currentUser, isPro } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { HideOn } from "@/components/HideOn";
import { isAdmin } from "@/lib/admin";
import { ThemeToggle } from "@/components/ThemeToggle";
import { currentTheme } from "@/lib/theme";

/** Оболонка застосунку: бічне меню, верхня панель, футер і нижня панель вкладок. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const unread = user ? unreadCount(user.id) : 0;
  const pro = isPro(user);
  const theme = await currentTheme();

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Головне меню">
        <Link href="/" className="brand">
          <LogoMark /> Вигідно
        </Link>
        <nav className="stack-sm" aria-label="Розділи">
          <NavLinks variant="sidebar" />
          {isAdmin(user) ? <AdminNavLink /> : null}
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
        <ThemeToggle initial={theme} />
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
          <Link href="/">Як це працює</Link>
          <Link href="/ceny">Ціни на деталі</Link>
          <Link href="/pro">Pro</Link>
          <Link href="/umovy">Умови</Link>
          <Link href="/pryvatnist">Конфіденційність</Link>
        </footer>
      </main>

      {!user ? <GuestNudge googleOn={googleEnabled()} /> : null}
      <nav className="tabbar" aria-label="Розділи">
        <NavLinks variant="tabbar" />
      </nav>
    </div>
  );
}
