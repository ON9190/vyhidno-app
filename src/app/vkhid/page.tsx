import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/security";
import { AuthForm } from "@/components/AuthForm";
import { LogoMark } from "@/components/Icon";

export const metadata: Metadata = { title: "Вхід", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/");
  if (await currentUser()) redirect(next);
  return (
    <div className="auth">
      <div className="card stack">
        <LogoMark size={44} />
        <div className="stack-sm">
          <h1>З поверненням</h1>
          <p className="muted">Увійдіть, щоб бачити свої бажання і сповіщення.</p>
        </div>
        <AuthForm mode="login" next={next} />
        <p className="small muted">
          Немає акаунта?{" "}
          <Link href={`/reiestratsiia?next=${encodeURIComponent(next)}`} className="link">
            Зареєструватися
          </Link>
        </p>
      </div>
    </div>
  );
}
