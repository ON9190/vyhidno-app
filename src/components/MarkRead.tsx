"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "./api";

/** Позначає сповіщення прочитаними через 1,5 с перегляду сторінки. */
export function MarkRead() {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => {
      api("/api/notifications/read", {})
        .then(() => router.refresh())
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [router]);
  return null;
}
