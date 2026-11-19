import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { wishMatches } from "@/lib/wishes";
import { PLAN } from "@/lib/plan";
import { getModel, regionName } from "@/lib/catalog";
import { now } from "@/lib/db";
import { uah, plural } from "@/lib/format";
import { DealCard } from "@/components/DealCard";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Збіги з бажанням", robots: { index: false } };

/** Оголошення, що підходять під одне бажання: від найдешевшого, з переходом до кожного. */
export default async function WishMatchesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) redirect(`/vkhid?next=${encodeURIComponent(`/bazhannia/${id}`)}`);
  const wishId = Number(id);
  if (!Number.isSafeInteger(wishId) || wishId <= 0) notFound();

  const pro = isPro(user);
  const at = now();
  const r = wishMatches(user.id, wishId, at - (pro ? PLAN.pro.feedDelayMs : PLAN.free.feedDelayMs));
  if (!r) notFound();
  const { wish, items, hidden } = r;
  const m = getModel(wish.model_id)!;
  const cond = wish.condition === "any" ? "б/у і нові" : wish.condition === "used" ? "б/у" : "нові";

  return (
    <>
      <Link href="/bazhannia" className="backlink">
        <Icon name="back" size={20} /> Бажання
      </Link>
      <div className="page-head">
        <span className="kicker">Збіги з бажанням</span>
        <h1>
          {m.name} до <span className="num">{uah(wish.max_price)}</span>
        </h1>
        <p>
          {cond} · {regionName(wish.region)} · оголошення за останні 7 днів, від найдешевшого
        </p>
      </div>

      {hidden > 0 ? (
        <section className="lock-banner" aria-label="Свіжі збіги в Pro">
          <span className="lock-ico">
            <Icon name="lock" />
          </span>
          <div>
            <div className="t">
              Ще {hidden} {plural(hidden, "свіжий збіг", "свіжі збіги", "свіжих збігів")} за останню годину
            </div>
            <p>У безкоштовному плані нові оголошення з&apos;являються із затримкою 60 хв. У Pro — одразу.</p>
          </div>
          <Link href="/pro" className="btn primary">
            Бачити одразу
          </Link>
        </section>
      ) : null}

      {items.length ? (
        <div className="stack-sm">
          <p className="small muted" data-testid="wish-matches-count">
            {items.length} {plural(items.length, "оголошення", "оголошення", "оголошень")}. Натисніть на картку, щоб побачити продавця, графік ціни й посилання на оголошення.
          </p>
          <div className="grid-cards">
            {items.map((l) => (
              <DealCard key={l.id} l={l} at={at} />
            ))}
          </div>
        </div>
      ) : (
        <div className="empty">
          <div className="h3">Зараз немає оголошень за цією ціною</div>
          <p>Щойно з&apos;явиться {m.name} до {uah(wish.max_price)}, надішлемо сповіщення.</p>
        </div>
      )}

      <p className="row wrap">
        <Link href={`/ceny/${m.id}`} className="more-link">
          Усі ціни на {m.name} <span aria-hidden="true">→</span>
        </Link>
      </p>
    </>
  );
}
