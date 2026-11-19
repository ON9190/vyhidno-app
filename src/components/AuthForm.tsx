"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { REGIONS } from "@/lib/catalog";
import { api, ApiError } from "./api";
import { Icon } from "./Icon";

export function AuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ msg: string; field?: string } | null>(null);
  const reg = mode === "register";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    try {
      await api(reg ? "/api/auth/register" : "/api/auth/login", {
        email: String(fd.get("email") || "").trim(),
        password: String(fd.get("password") || ""),
        ...(reg ? { region: fd.get("region"), accept: fd.get("accept") === "on" } : {}),
      });
      router.replace(next);
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setErr({ msg: a.message, field: a.field });
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate data-testid={`${mode}-form`}>
      <div className="field">
        <label className="label" htmlFor={`${id}-e`}>
          Email
        </label>
        <input id={`${id}-e`} name="email" type="email" className="input" autoComplete="email" inputMode="email" required maxLength={254} aria-invalid={err?.field === "email" || undefined} />
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-p`}>
          Пароль
        </label>
        <div className="input-wrap">
          <input
            id={`${id}-p`}
            name="password"
            type={show ? "text" : "password"}
            className="input"
            autoComplete={reg ? "new-password" : "current-password"}
            required
            minLength={reg ? 10 : 1}
            maxLength={128}
            aria-invalid={err?.field === "password" || undefined}
            aria-describedby={reg ? `${id}-ph` : undefined}
          />
          <button type="button" className="iconbtn suffix" aria-label={show ? "Сховати пароль" : "Показати пароль"} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            <Icon name={show ? "eyeoff" : "eye"} size={20} />
          </button>
        </div>
        {reg ? (
          <span id={`${id}-ph`} className="hint">
            Щонайменше 10 символів. Найкраще — фраза з кількох слів.
          </span>
        ) : null}
      </div>
      {reg ? (
        <>
          <div className="field">
            <label className="label" htmlFor={`${id}-r`}>
              Регіон <span className="muted">(необов'язково)</span>
            </label>
            <select id={`${id}-r`} name="region" className="select" defaultValue="all">
              <option value="all">Вся Україна</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <label className="check small">
            <input type="checkbox" name="accept" className="checkbox" required aria-invalid={err?.field === "accept" || undefined} />
            <span>
              Погоджуюсь з{" "}
              <Link href="/umovy" className="link" target="_blank">
                умовами
              </Link>{" "}
              і{" "}
              <Link href="/pryvatnist" className="link" target="_blank">
                політикою конфіденційності
              </Link>
            </span>
          </label>
        </>
      ) : null}
      {err ? (
        <p className="alert error" role="alert">
          {err.msg}
        </p>
      ) : null}
      <button className="btn primary block" disabled={busy}>
        {busy ? "Зачекайте…" : reg ? "Створити акаунт" : "Увійти"}
      </button>
    </form>
  );
}
