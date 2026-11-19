import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { buildsThisMonth, GAMES } from "@/lib/build";
import { PLAN } from "@/lib/plan";
import { BuildForm } from "@/components/BuildForm";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = {
  title: "Підбір збірки під гру",
  description: "Скажіть, у що граєте і скільки маєте — підберемо сумісну збірку з вигідних оголошень.",
};

export default async function BuildPage() {
  const user = await currentUser();
  const pro = isPro(user);
  const used = user ? buildsThisMonth(user.id) : 0;
  const left = pro ? Infinity : Math.max(0, PLAN.free.buildsPerMonth - used);

  return (
    <>
      <div className="page-head">
        <h1>Збірка під гру</h1>
        <p>Оберіть гру, бажаний FPS і бюджет. Підберемо сумісні деталі з актуальних оголошень і порахуємо, скільки заощадите порівняно з новими.</p>
      </div>
      {!user ? (
        <div className="card stack" data-testid="build-guest">
          <h2 className="h2">Увійдіть, щоб підібрати збірку</h2>
          <p className="muted">Безкоштовно — 1 збірка на місяць, у Pro — без обмежень.</p>
          <div className="row wrap">
            <Link href="/reiestratsiia?next=/zbirka" className="btn primary">
              Створити акаунт
            </Link>
            <Link href="/vkhid?next=/zbirka" className="btn ghost">
              Увійти
            </Link>
          </div>
        </div>
      ) : (
        <BuildForm games={GAMES.map((g) => ({ id: g.id, name: g.name }))} left={Number.isFinite(left) ? left : null} />
      )}
      <p className="small muted note-line">
        <Icon name="shield" size={16} className="inline-ico" /> FPS — орієнтовна оцінка для 1080p, високих налаштувань. Реальний результат залежить від сцени, драйверів і охолодження.
      </p>
    </>
  );
}
