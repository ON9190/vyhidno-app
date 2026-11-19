import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { safeNextPath } from "@/lib/security";
import { AuthForm } from "@/components/AuthForm";
import { LogoMark } from "@/components/Icon";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { googleEnabled } from "@/lib/google";

export const metadata: Metadata = { title: "Вхід", robots: { index: false } };

const ERRORS: Record<string, string> = {
  google_cancel: "Вхід через Google скасовано.",
  google_state: "Сесія входу застаріла. Спробуйте ще раз.",
  google_failed: "Google не підтвердив вхід. Спробуйте ще раз або увійдіть через email.",
  google_off: "Вхід через Google поки недоступний.",
  rate: "Забагато спроб. Спробуйте за кілька хвилин.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next, "/znakhidky");
  const err = sp.err ? ERRORS[sp.err] : undefined;
  if (await currentUser()) redirect(next);
  return (
    <div className="auth">
      <div className="card stack">
        <LogoMark size={44} />
        <div className="stack-sm">
          <h1>З поверненням</h1>
          <p className="muted">Увійдіть, щоб бачити свої бажання і сповіщення.</p>
        </div>
        {err ? (
          <p className="alert error small" role="alert">
            {err}
          </p>
        ) : null}
        {googleEnabled() ? (
          <>
            <GoogleButton next={next} />
            <OrDivider />
          </>
        ) : null}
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
