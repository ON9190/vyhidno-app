import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getListing, marketMedian, priceHistory } from "@/lib/listings";
import { getModel, regionName } from "@/lib/catalog";
import { currentUser, isPro } from "@/lib/auth";
import { PLAN } from "@/lib/plan";
import { uah, ago, sellerAge } from "@/lib/format";
import { now, db } from "@/lib/db";
import { PriceChart } from "@/components/PriceChart";
import { Icon } from "@/components/Icon";
import { safeListingUrl } from "@/lib/security";

type Props = { params: Promise<{ id: string }> };

async function load(idStr: string) {
  const id = Number(idStr);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return getListing(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await load((await params).id);
  const m = getModel(l?.model_id);
  return { title: l ? `${m?.name ?? l.title} за ${uah(l.price)}` : "Оголошення", robots: { index: false } };
}

export default async function ListingPage({ params }: Props) {
  const l = await load((await params).id);
  if (!l) notFound();
  const user = await currentUser();
  const pro = isPro(user);
  const at = now();
  // безкоштовний план не бачить свіжих оголошень за прямим посиланням, крім тих, що прийшли у сповіщенні
  if (!pro && l.posted_at > at - PLAN.free.feedDelayMs && !(user && hasNotification(user.id, l.id))) {
    return <LockedFresh />;
  }
  const m = getModel(l.model_id);
  const current = m ? marketMedian(m.id, l.condition, at) : { median: null, count: 0 };
  const history = m ? priceHistory(m.id, l.condition, 30, at) : [];
  const ref = l.median_at_post ?? current.median;
  const diff = ref ? ref - l.price : 0;
  const url = safeListingUrl(l.url);
  const heroClass = l.flag === "suspicious" ? "warn" : l.flag === "deal" ? "" : "plain";

  return (
    <>
      <Link href="/znakhidky" className="backlink">
        <Icon name="back" size={20} /> Знахідки
      </Link>
      <div className="page-head">
        <span className="kicker">{l.condition === "used" ? "Б/у" : "Нове"} · {l.city}</span>
        <h1>{m?.name ?? "Невідома модель"}</h1>
        <p>{l.title}</p>
      </div>

      <div className="detail">
        <section className={`card green price-hero ${heroClass}`} aria-label="Ціна">
          <div className="big num" data-testid="listing-price">
            {uah(l.price)}
          </div>
          {ref ? (
            <div className="delta">
              {l.flag === "suspicious"
                ? `На ${uah(diff)} дешевше ринку — надто дешево, будьте обережні`
                : diff > 0
                  ? `На ${uah(diff)} дешевше за ринок`
                  : diff < 0
                    ? `На ${uah(-diff)} дорожче за ринок`
                    : "Ринкова ціна"}
            </div>
          ) : (
            <div className="delta">Замало даних для оцінки</div>
          )}
          <p className="small muted">
            Медіана {l.condition === "used" ? "б/у" : "нових"} за 30 днів: <b className="num">{uah(current.median)}</b> · {current.count} оголошень
          </p>
          {gone(l.gone_at)}
          <div className="actions">
            {url ? (
              <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer nofollow">
                Відкрити оголошення <Icon name="external" size={18} />
              </a>
            ) : (
              <span className="btn demo" aria-disabled="true" title="Демо-дані: оригінального оголошення немає">
                Демо: без посилання
              </span>
            )}
            {m ? (
              <Link className="btn ghost" href={`/bazhannia?model=${m.id}&max=${Math.round(l.price / 100) * 100}`}>
                <Icon name="heart" size={18} /> Стежити за ціною
              </Link>
            ) : null}
          </div>
        </section>

        <section className="card chart-card" aria-labelledby="h-chart">
          <h2 id="h-chart" className="h3">
            Ціна моделі, 30 днів
          </h2>
          <PriceChart points={history} mark={{ day: Math.min(l.posted_at, at), price: l.price }} label={`Медіана цін ${m?.name ?? ""}`} />
          {history.length ? (
            <dl className="kv range">
              <div>
                <dt>Найнижча медіана за 30 днів</dt>
                <dd className="num">{uah(Math.min(...history.map((h) => h.median)))}</dd>
              </div>
              <div>
                <dt>Найвища медіана за 30 днів</dt>
                <dd className="num">{uah(Math.max(...history.map((h) => h.median)))}</dd>
              </div>
            </dl>
          ) : null}
          {m ? (
            <Link className="more-link" href={`/ceny/${m.id}`}>
              Усі ціни на {m.name} <span aria-hidden="true">→</span>
            </Link>
          ) : null}
        </section>

        <section className="card" aria-labelledby="h-seller">
          <h2 id="h-seller" className="h3">
            Продавець і оголошення
          </h2>
          <dl className="kv">
            <div>
              <dt>Продавець на сайті</dt>
              <dd>{sellerAge(l.seller_since, at)}</dd>
            </div>
            <div>
              <dt>Оголошень у продавця</dt>
              <dd>{l.seller_listings ?? "—"}</dd>
            </div>
            <div>
              <dt>Опубліковано</dt>
              <dd>{ago(l.posted_at, at)}</dd>
            </div>
            <div>
              <dt>Регіон</dt>
              <dd>
                {regionName(l.region)}, {l.city}
              </dd>
            </div>
          </dl>
        </section>

        <section className={`card tips ${l.flag === "suspicious" ? "" : "soft"}`} aria-labelledby="h-tips">
          <h2 id="h-tips" className="h3 row">
            <Icon name="shield" size={20} /> Як купити безпечно
          </h2>
          <ul className="list-plain small">
            <li className="check">
              <Icon name="check" size={18} /> Оплачуйте лише після огляду при отриманні — не передоплатою.
            </li>
            <li className="check">
              <Icon name="check" size={18} /> {m?.category === "gpu" ? "Попросіть відео стрес-тесту (FurMark/OCCT) і перевірте карту на місці." : "Перевірте деталь на місці або попросіть відео роботи."}
            </li>
            <li className="check">
              <Icon name="check" size={18} /> Не переходьте за посиланнями «на оплату» від продавця в месенджерах.
            </li>
          </ul>
        </section>

      </div>
    </>
  );
}

function gone(goneAt: number | null) {
  if (!goneAt) return null;
  return <p className="alert info small">Оголошення вже зникло — схоже, деталь продали.</p>;
}

function LockedFresh() {
  return (
    <div className="auth">
      <div className="card stack">
        <span className="lock-ico">
          <Icon name="lock" />
        </span>
        <h1>Свіжа знахідка</h1>
        <p className="muted">Це оголошення з'явилося менше години тому. У безкоштовному плані воно стане доступним пізніше, а в Pro — одразу.</p>
        <Link href="/pro" className="btn primary block">
          Відкрити з Pro
        </Link>
        <Link href="/znakhidky" className="btn ghost block">
          До знахідок
        </Link>
      </div>
    </div>
  );
}

function hasNotification(userId: number, listingId: number) {
  return !!db().prepare("SELECT 1 FROM notifications WHERE user_id = ? AND listing_id = ? AND delivered_at IS NOT NULL").get(userId, listingId);
}
