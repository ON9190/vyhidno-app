import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/security";
import { AuthForm } from "@/components/AuthForm";
import { LogoMark } from "@/components/Icon";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { googleEnabled } from "@/lib/google";

export const metadata: Metadata = { title: "Реєстрація", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/bazhannia");
  if (await currentUser()) redirect(next);
  return (
    <div className="auth">
      <div className="card stack">
        <LogoMark size={44} />
        <div className="stack-sm">
          <h1>Створіть акаунт</h1>
          <p className="muted">Безкоштовно: 3 бажання зі сповіщеннями і підбір збірки.</p>
        </div>
        {googleEnabled() ? (
          <>
            <GoogleButton next={next} />
            <p className="tiny muted">
              Продовжуючи з Google, ви погоджуєтеся з{" "}
              <Link href="/umovy" className="link">
                умовами
              </Link>{" "}
              і{" "}
              <Link href="/pryvatnist" className="link">
                політикою конфіденційності
              </Link>
              .
            </p>
            <OrDivider />
          </>
        ) : null}
        <AuthForm mode="register" next={next} />
        <p className="small muted">
          Вже є акаунт?{" "}
          <Link href={`/vkhid?next=${encodeURIComponent(next)}`} className="link">
            Увійти
          </Link>
        </p>
      </div>
    </div>
  );
}
