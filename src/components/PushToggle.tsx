"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Icon } from "./Icon";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "unconfigured";

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(ios && !standalone ? "ios-install" : "unsupported");
        return;
      }
      if (!vapidKey) return setState("unconfigured");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [vapidKey]);

  async function enable() {
    setBusy(true);
    setErr("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(vapidKey) });
      const j = sub.toJSON();
      await api("/api/push/subscribe", { endpoint: j.endpoint, keys: j.keys });
      setState("on");
    } catch (e) {
      setErr((e as Error).message || "Не вдалося увімкнути сповіщення.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api("/api/push/unsubscribe", { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  const text: Record<State, string> = {
    loading: "Перевіряємо підтримку сповіщень…",
    unsupported: "Цей браузер не підтримує push. Сповіщення все одно з'являтимуться в розділі «Сповіщення».",
    "ios-install": "На iPhone: натисніть «Поділитися» → «На початковий екран», відкрийте Вигідно з іконки й увімкніть сповіщення тут.",
    denied: "Сповіщення заблоковані в налаштуваннях браузера. Дозвольте їх для цього сайту й оновіть сторінку.",
    off: "Отримуйте push на телефон чи комп'ютер, щойно з'явиться знахідка.",
    on: "Push-сповіщення увімкнено на цьому пристрої.",
    unconfigured: "Push-сповіщення ще не налаштовані на сервері. Сповіщення з'являтимуться в розділі «Сповіщення».",
  };

  return (
    <div className="card stack-sm" data-testid="push-card">
      <div className="row">
        <Icon name="bell" />
        <h2 className="h3">Сповіщення на пристрій</h2>
      </div>
      <p className="small muted">{text[state]}</p>
      {err ? (
        <p className="alert error small" role="alert">
          {err}
        </p>
      ) : null}
      {state === "off" ? (
        <button className="btn dark" onClick={enable} disabled={busy}>
          {busy ? "Вмикаємо…" : "Увімкнути сповіщення"}
        </button>
      ) : null}
      {state === "on" ? (
        <button className="btn ghost" onClick={disable} disabled={busy}>
          Вимкнути на цьому пристрої
        </button>
      ) : null}
    </div>
  );
}
