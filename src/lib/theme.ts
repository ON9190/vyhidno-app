import { cookies } from "next/headers";
import type { Theme } from "@/components/ThemeToggle";

/** Тема з cookie, яку ставить перемикач: system (за замовчуванням), light або dark. */
export async function currentTheme(): Promise<Theme> {
  const v = (await cookies()).get("theme")?.value;
  return v === "light" || v === "dark" ? v : "system";
}
