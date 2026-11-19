"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./api";

export function CheckoutButton({ period, loggedIn, primary, label }: { period: "month" | "year"; loggedIn: boolean; primary?: boolean; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="stack-sm">
      <button
        className={`btn block ${primary ? "primary" : "dark"}`}
        disabled={busy}
        data-testid={`checkout-${period}`}
        onClick={async () => {
          if (!loggedIn) return router.push(`/reiestratsiia?next=/pro`);
          setBusy(true);
          setErr("");
          try {
            const r = await api<{ pageUrl: string }>("/api/pay/checkout", { period });
            // лише наш домен або домен платіжного провайдера
            const u = new URL(r.pageUrl, location.origin);
            if (u.origin === location.origin || u.hostname.endsWith(".monobank.ua") || u.hostname === "pay.mbnk.biz") location.assign(u.toString());
            else throw new Error("Некоректна адреса оплати.");
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Переходимо до оплати…" : label}
      </button>
      {err ? (
        <p className="alert error small" role="alert">
          {err}
        </p>
      ) : null}
    </div>
  );
}

export function DemoPay({ invoice }: { invoice: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="stack-sm">
      <button
        className="btn primary block"
        disabled={busy}
        data-testid="demo-pay"
        onClick={async () => {
          setBusy(true);
          setErr("");
          try {
            await api("/api/pay/demo-complete", { invoice });
            router.push("/pro?paid=1");
            router.refresh();
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? "Обробляємо…" : "Оплатити (тест)"}
      </button>
      {err ? (
        <p className="alert error small" role="alert">
          {err}
        </p>
      ) : null}
    </div>
  );
}
