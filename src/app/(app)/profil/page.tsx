import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { dateUk } from "@/lib/format";
import { ProfileSettings } from "@/components/Profile";
import { PushToggle } from "@/components/PushToggle";
import { Icon } from "@/components/Icon";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Профіль", robots: { index: false } };

export default async function ProfilePage() {
  const user = await currentUser();
  if (!user) {
    return (
      <div className="auth">
        <div className="card stack">
          <span className="lock-ico">
            <Icon name="user" />
          </span>
          <h1>Ваш профіль</h1>
          <p className="muted">Увійдіть, щоб керувати бажаннями, сповіщеннями і підпискою.</p>
          <Link href="/vkhid?next=/profil" className="btn primary block">
            Увійти
          </Link>
          <Link href="/reiestratsiia?next=/profil" className="btn ghost block">
            Створити акаунт
          </Link>
        </div>
      </div>
    );
  }
  const pro = isPro(user);
  return (
    <>
      <div className="page-head">
        <h1>Профіль</h1>
        <p data-testid="profile-email">{user.email}</p>
      </div>
      <div className="two-col">
        <div className="stack">
          <section className={`card ${pro ? "green" : "navy"} stack-sm`} aria-labelledby="h-plan">
            <h2 id="h-plan" className="h2">
              {pro ? "Pro активний" : "Безкоштовний план"}
            </h2>
            <p className={pro ? "small" : "small muted"}>{pro ? `Діє до ${dateUk(user.pro_until)}. Сповіщення — до 5 хвилин.` : "Стрічка із затримкою 60 хв, до 3 бажань, 1 підбір збірки на місяць."}</p>
            <Link href="/pro" className={`btn ${pro ? "ghost" : "primary"}`}>
              {pro ? "Продовжити Pro" : "Перейти на Pro"}
            </Link>
          </section>
          <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY || ""} />
          <ProfileSettings region={user.region} />
        </div>
        <aside className="stack">
          <nav className="card stack-sm" aria-label="Швидкі посилання">
            <Link href="/spovishchennia" className="model-link">
              <span className="row">
                <Icon name="bell" size={20} /> Сповіщення
              </span>
              <span aria-hidden="true">›</span>
            </Link>
            <Link href="/bazhannia" className="model-link">
              <span className="row">
                <Icon name="heart" size={20} /> Мої бажання
              </span>
              <span aria-hidden="true">›</span>
            </Link>
            <Link href="/ceny" className="model-link">
              <span className="row">
                <Icon name="chart" size={20} /> Ціни на деталі
              </span>
              <span aria-hidden="true">›</span>
            </Link>
            {isAdmin(user) ? (
              <Link href="/admin" className="model-link">
                <span className="row">
                  <Icon name="shield" size={20} /> Адмінка
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            ) : null}
          </nav>
        </aside>
      </div>
    </>
  );
}
