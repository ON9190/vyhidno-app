import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { getPayment, demoAllowed } from "@/lib/payments";
import { PRICES } from "@/lib/plan";
import { DemoPay } from "@/components/Checkout";

export const metadata: Metadata = { title: "Тестова оплата", robots: { index: false } };

export default async function DemoPayPage({ searchParams }: { searchParams: Promise<{ invoice?: string }> }) {
  if (!demoAllowed()) notFound();
  const { invoice } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/vkhid?next=/pro");
  const p = invoice ? getPayment(invoice) : undefined;
  if (!p || p.user_id !== user.id || p.provider !== "demo") notFound();

  return (
    <div className="auth">
      <div className="card stack">
        <span className="pill amber">Тестовий режим — гроші не списуються</span>
        <h1>Оплата Вигідно Pro</h1>
        <dl className="kv">
          <div>
            <dt>Тариф</dt>
            <dd>{PRICES[p.period].label}</dd>
          </div>
          <div>
            <dt>Сума</dt>
            <dd className="num">{p.amount} ₴</dd>
          </div>
          <div>
            <dt>Статус</dt>
            <dd>{p.status === "success" ? "оплачено" : "очікує оплати"}</dd>
          </div>
        </dl>
        {p.status === "success" ? (
          <Link href="/pro" className="btn ghost block">
            Повернутися
          </Link>
        ) : (
          <DemoPay invoice={invoice!} />
        )}
        <p className="tiny muted">У робочому режимі тут відкривається сторінка оплати Monobank.</p>
      </div>
    </div>
  );
}
