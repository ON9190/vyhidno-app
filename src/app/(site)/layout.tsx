import Link from "next/link";
import { LogoMark } from "@/components/Icon";
import { currentUser } from "@/lib/auth";
import "./site.css";

/** Оболонка лендінгу: власна шапка й футер, без бічного меню застосунку. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="site">
      <header className="site-nav">
        <div className="wrap site-nav-in">
          <Link href="/radar" className="brand" aria-label="Вигідно — про сервіс">
            <LogoMark /> <span>Вигідно</span>
          </Link>
          <nav className="site-links" aria-label="Розділи сайту">
            <Link href="/">Знахідки</Link>
            <Link href="/ceny">Ціни</Link>
            <Link href="/pro">Pro</Link>
          </nav>
          {user ? (
            <Link href="/" className="btn primary sm">
              Відкрити знахідки
            </Link>
          ) : (
            <Link href="/reiestratsiia" className="btn primary sm">
              Створити акаунт
            </Link>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
