"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const START = "vyhidno_guest_start";
const DISMISS = "vyhidno_guest_dismissed";
const FREE_MS = 15 * 60_000; // 15 хвилин без реєстрації
const AGAIN_MS = 5 * 60_000; // після «Пізніше» — не частіше ніж раз на 5 хвилин
const SKIP = ["/vkhid", "/reiestratsiia"];

// localStorage може бути недоступний (приватний режим) — тоді просто не нагадуємо
const read = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0;
  } catch {
    return 0;
  }
};
const write = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {}
};

/**
 * М'яке нагадування для гостя: перші 15 хвилин користуйтеся всім, що не потребує акаунта,
 * потім — вікно з пропозицією зареєструватися. Його можна закрити; повторюється при переходах.
 */
export function GuestNudge({ googleOn }: { googleOn: boolean }) {
  const path = usePathname() || "/";
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!read(START)) write(START, Date.now());
    const due = () => {
      const t = Date.now();
      return read(START) > 0 && t - read(START) >= FREE_MS && t - read(DISMISS) >= AGAIN_MS && !SKIP.some((p) => path.startsWith(p));
    };
    const open = () => {
      if (due() && dlg.current && !dlg.current.open) dlg.current.showModal();
    };
    open();
    // якщо гість читає одну сторінку довше — покажемо, щойно мине 15 хвилин
    const left = Math.max(0, read(START) + FREE_MS - Date.now());
    const timer = setTimeout(open, left + 500);
    return () => clearTimeout(timer);
  }, [path]);

  const next = encodeURIComponent(path);
  return (
    <dialog ref={dlg} className="nudge" aria-labelledby="nudge-h" onClose={() => write(DISMISS, Date.now())}>
      <h2 id="nudge-h" className="h2">
        Збережіть свої знахідки
      </h2>
      <p className="muted">Акаунт безкоштовний і створюється за кілька секунд: 3 бажання зі сповіщеннями про знижки і підбір збірки під гру.</p>
      <div className="stack-sm">
        {googleOn ? (
          <a className="btn primary block" href={`/api/auth/google?next=${next}`}>
            Продовжити з Google
          </a>
        ) : null}
        <Link href={`/reiestratsiia?next=${next}`} className={`btn ${googleOn ? "ghost" : "primary"} block`} onClick={() => dlg.current?.close()}>
          Створити акаунт з email
        </Link>
        <button type="button" className="btn ghost block nudge-later" onClick={() => dlg.current?.close()}>
          Пізніше
        </button>
      </div>
    </dialog>
  );
}
