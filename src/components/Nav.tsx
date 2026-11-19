"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

export const NAV = [
  { href: "/znakhidky", label: "Знахідки", icon: "radar" },
  { href: "/bazhannia", label: "Бажання", icon: "heart" },
  { href: "/zbirka", label: "Збірка", icon: "cpu" },
  { href: "/profil", label: "Профіль", icon: "user" },
] as const;

function active(path: string, href: string) {
  if (href === "/znakhidky") return path === "/znakhidky" || path.startsWith("/l/") || path.startsWith("/ceny");
  return path === href || path.startsWith(href + "/");
}

export function NavLinks({ variant }: { variant: "tabbar" | "sidebar" }) {
  const path = usePathname() || "/";
  return (
    <>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} className="navlink" aria-current={active(path, n.href) ? "page" : undefined} data-testid={`nav-${variant}-${n.icon}`}>
          <span className="ico-wrap">
            <Icon name={n.icon} />
          </span>
          <span>{n.label}</span>
        </Link>
      ))}
    </>
  );
}

/** Пункт «Адмінка» в бічному меню (показується лише адміну — це вирішує сервер). */
export function AdminNavLink() {
  const path = usePathname() || "/";
  return (
    <Link href="/admin" className="navlink" aria-current={path === "/admin" ? "page" : undefined}>
      <span className="ico-wrap">
        <Icon name="shield" />
      </span>
      <span>Адмінка</span>
    </Link>
  );
}
