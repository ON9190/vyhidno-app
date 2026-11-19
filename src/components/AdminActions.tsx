"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

/** Кнопки «видати / зняти Pro» для рядка користувача. */
export function ProControls({ userId, email, pro }: { userId: number; email: string; pro: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (days: 0 | 30 | 365) => {
    if (days === 0 && !confirm(`Зняти Pro з ${email}?`)) return;
    setBusy(true);
    setErr("");
    try {
      await api("/api/admin/pro", { userId, days });
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="adm-actions">
      <button className="btn ghost sm" disabled={busy} onClick={() => run(30)} aria-label={`Додати 30 днів Pro для ${email}`}>
        +30 днів
      </button>
      <button className="btn ghost sm" disabled={busy} onClick={() => run(365)} aria-label={`Додати рік Pro для ${email}`}>
        +рік
      </button>
      {pro ? (
        <button className="btn danger sm" disabled={busy} onClick={() => run(0)} aria-label={`Зняти Pro з ${email}`}>
          Зняти
        </button>
      ) : null}
      {err ? (
        <span className="tiny adm-err" role="alert">
          {err}
        </span>
      ) : null}
    </div>
  );
}

/** Зняти оголошення з публікації / повернути. */
export function HideControl({ id, hidden }: { id: number; hidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`btn sm ${hidden ? "ghost" : "danger"}`}
      disabled={busy}
      aria-label={hidden ? `Повернути оголошення ${id}` : `Приховати оголошення ${id}`}
      onClick={async () => {
        setBusy(true);
        try {
          await api("/api/admin/listing", { id, hidden: !hidden });
          router.refresh();
        } catch (e) {
          alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {hidden ? "Повернути" : "Приховати"}
    </button>
  );
}
