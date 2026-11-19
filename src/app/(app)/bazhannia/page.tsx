import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { listWishes } from "@/lib/wishes";
import { PLAN } from "@/lib/plan";
import { getModel, regionName, MODEL_BY_ID } from "@/lib/catalog";
import { uah, plural } from "@/lib/format";
import { Thumb } from "@/components/DealCard";
import { WishForm, DeleteWish } from "@/components/WishForm";
import { PushToggle } from "@/components/PushToggle";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Бажання", robots: { index: false } };

export default async function WishesPage({ searchParams }: { searchParams: Promise<{ model?: string; max?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) return <Guest next={`/bazhannia${sp.model ? `?model=${encodeURIComponent(sp.model)}&max=${encodeURIComponent(sp.max ?? "")}` : ""}`} />;

  const pro = isPro(user);
  const wishes = listWishes(user.id);
  const limit = pro ? PLAN.pro.wishes : PLAN.free.wishes;
  const preset = sp.model && MODEL_BY_ID.has(sp.model) ? { modelId: sp.model, maxPrice: Number(sp.max) || undefined } : undefined;
  const full = wishes.length >= limit;

  return (
    <>
      <div className="page-head">
        <h1>Бажання</h1>
        <p>Що шукаєте і за скільки. Щойно з'явиться оголошення — надішлемо сповіщення.</p>
      </div>
      <div className="two-col">
        <section className="stack" aria-labelledby="h-list">
          <div className="row between">
            <h2 id="h-list" className="h2">
              Мої бажання
            </h2>
            <span className="small muted num" data-testid="wish-usage">
              {pro ? `${wishes.length} ${plural(wishes.length, "бажання", "бажання", "бажань")} · без обмежень` : `${wishes.length} з ${limit}`}
            </span>
          </div>
          {!pro ? (
            <progress className="progress" value={wishes.length} max={limit} aria-label="Використано бажань" />
          ) : null}
          {wishes.length ? (
            <ul className="list-plain" data-testid="wish-list">
              {wishes.map((w) => {
                const m = getModel(w.model_id)!;
                return (
                  <li key={w.id} className="wish">
                    <Thumb modelId={w.model_id} />
                    <div>
                      <div className="h3">
                        <Link href={`/bazhannia/${w.id}`} className="wish-link">
                          {m.name}
                        </Link>
                      </div>
                      <div className="small muted">
                        до {uah(w.max_price)} · {w.condition === "any" ? "б/у і нові" : w.condition === "used" ? "б/у" : "нові"} · {regionName(w.region)}
                      </div>
                      <div className="row wrap tiny">
                        {w.matches ? (
                          <span className="pill">
                            {w.matches} {plural(w.matches, "збіг", "збіги", "збігів")} зараз
                          </span>
                        ) : (
                          <span className="pill grey">поки немає</span>
                        )}
                        {w.best ? <span className="muted">найдешевше: {uah(w.best)}</span> : null}

                      </div>
                    </div>
                    <div className="wish-side">
                      {w.matches ? (
                        <span className="wish-go" aria-hidden="true">
                          Переглянути <span className="wish-arrow">→</span>
                        </span>
                      ) : null}
                      <DeleteWish id={w.id} name={m.name} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card soft empty">
              <div className="h3">Ще немає бажань</div>
              <p>Додайте першу деталь — наприклад, «RTX 3060 до 8 000 ₴».</p>
            </div>
          )}
          <PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY || ""} />
        </section>

        <aside className="sticky stack" aria-labelledby="h-add">
          <div className="card stack">
            <h2 id="h-add" className="h2">
              Додати бажання
            </h2>
            <WishForm preset={preset} full={full} limit={limit} />
          </div>
          {!pro ? <p className="small muted">Безкоштовно сповіщення приходять із затримкою до години. У Pro — одразу.</p> : null}
        </aside>
      </div>
    </>
  );
}

function Guest({ next }: { next: string }) {
  return (
    <div className="auth">
      <div className="card stack">
        <span className="lock-ico">
          <Icon name="heart" />
        </span>
        <h1>Стежте за потрібними деталями</h1>
        <p className="muted">Увійдіть, щоб додати бажання й отримувати сповіщення, коли з'явиться потрібна деталь за вашою ціною.</p>
        <Link href={`/reiestratsiia?next=${encodeURIComponent(next)}`} className="btn primary block">
          Створити акаунт
        </Link>
        <Link href={`/vkhid?next=${encodeURIComponent(next)}`} className="btn ghost block">
          У мене вже є акаунт
        </Link>
      </div>
    </div>
  );
}
