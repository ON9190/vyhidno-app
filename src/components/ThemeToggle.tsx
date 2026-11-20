"use client";
import { useState } from "react";

export type Theme = "system" | "light" | "dark";
const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Theme, string> = { system: "Тема: як у системі", light: "Тема: світла", dark: "Тема: темна" };

/**
 * Перемикач теми: як у системі → світла → темна. Вибір зберігається в cookie, тож сервер одразу
 * віддає сторінку в потрібній темі, без спалаху світлої при завантаженні.
 */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const next = NEXT[theme];
  return (
    <button
      type="button"
      className="iconbtn theme-toggle"
      aria-label={`${LABEL[theme]}. Змінити на: ${LABEL[next].replace("Тема: ", "")}`}
      title={LABEL[theme]}
      onClick={() => {
        setTheme(next);
        const root = document.documentElement;
        if (next === "system") root.removeAttribute("data-theme");
        else root.setAttribute("data-theme", next);
        document.cookie = `theme=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {theme === "light" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : theme === "dark" ? (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
          </>
        )}
      </svg>
    </button>
  );
}

