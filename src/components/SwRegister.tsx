"use client";
import { useEffect } from "react";

/** Реєструє service worker (офлайн-сторінка і push). nonce — для сумісності з CSP. */
export function SwRegister({ nonce }: { nonce?: string }) {
  void nonce;
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
  }, []);
  return null;
}
