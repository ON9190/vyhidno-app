"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { REGIONS } from "@/lib/catalog";
import { api } from "./api";
import { Icon } from "./Icon";

export function ProfileSettings({ region }: { region: string }) {
  const router = useRouter();
  const id = useId();
  const [msg, setMsg] = useState<{ t: "ok" | "error"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const [confirmText, setConfirmText] = useState("");

  return (
    <>
      <section className="card stack" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="h2">
          Налаштування
        </h2>
        <div className="field">
          <label className="label" htmlFor={`${id}-r`}>
            Ваш регіон
          </label>
          <select
            id={`${id}-r`}
            className="select"
            defaultValue={region}
            onChange={async (e) => {
              setMsg(null);
              try {
                await api("/api/account/region", { region: e.target.value });
                setMsg({ t: "ok", m: "Регіон збережено." });
                router.refresh();
              } catch (er) {
                setMsg({ t: "error", m: (er as Error).message });
              }
            }}
          >
            <option value="all">Вся Україна</option>
            {REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <span className="hint">Використовується як типовий регіон для нових бажань.</span>
        </div>
        {msg ? (
          <p className={`alert ${msg.t} small`} role={msg.t === "error" ? "alert" : "status"}>
            {msg.m}
          </p>
        ) : null}
        <div className="row wrap">
          <button
            className="btn ghost"
            disabled={busy}
            data-testid="logout"
            onClick={async () => {
              setBusy(true);
              await api("/api/auth/logout", {}).catch(() => {});
              router.push("/");
              router.refresh();
            }}
          >
            <Icon name="logout" size={18} /> Вийти
          </button>
        </div>
        <div className="danger-zone">
          <div>
            <div className="h3">Видалення акаунта</div>
            <p className="small muted">Назавжди прибирає бажання, сповіщення та історію підборів.</p>
          </div>
          <button className="btn danger" onClick={() => dlg.current?.showModal()}>
            <Icon name="trash" size={18} /> Видалити акаунт
          </button>
        </div>
      </section>

      <dialog ref={dlg} aria-labelledby={`${id}-dh`} onClose={() => setConfirmText("")}>
        <form
          method="dialog"
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api("/api/account/delete", { confirm: confirmText });
              router.push("/");
              router.refresh();
            } catch (er) {
              setMsg({ t: "error", m: (er as Error).message });
              dlg.current?.close();
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 id={`${id}-dh`} className="h2">
            Видалити акаунт?
          </h2>
          <p className="muted small">Буде назавжди видалено бажання, сповіщення та історію підборів. Активну підписку Pro не буде відновлено.</p>
          <div className="field">
            <label className="label" htmlFor={`${id}-c`}>
              Введіть слово ВИДАЛИТИ
            </label>
            <input id={`${id}-c`} className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
          </div>
          <div className="row wrap">
            <button type="button" className="btn ghost" onClick={() => dlg.current?.close()}>
              Скасувати
            </button>
            <button className="btn danger" disabled={confirmText.trim().toUpperCase() !== "ВИДАЛИТИ" || busy}>
              Видалити назавжди
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
