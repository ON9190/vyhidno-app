"use client";
import { usePathname } from "next/navigation";

/** Ховає вміст на сторінках, де він дублює саму сторінку (кнопка «Увійти» на сторінці входу, реклама Pro на сторінці Pro). */
export function HideOn({ paths, children }: { paths: string[]; children: React.ReactNode }) {
  const path = usePathname() || "/";
  return paths.some((p) => path === p || path.startsWith(p + "/")) ? null : <>{children}</>;
}
