import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getModel, categoryOf } from "@/lib/catalog";
import { modelSummary, priceHistory, modelDeals } from "@/lib/listings";
import { currentUser, isPro } from "@/lib/auth";
import { PLAN } from "@/lib/plan";
import { uah, dateUk } from "@/lib/format";
import { now } from "@/lib/db";
import { PriceChart } from "@/components/PriceChart";
import { DealCard } from "@/components/DealCard";
import { Icon } from "@/components/Icon";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ range?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = getModel((await params).slug);
  if (!m) return { title: "Модель не знайдена" };
  const s = modelSummary(m.id);
  return {
    title: `Скільки коштує ${m.name} б/у сьогодні`,
    description: `Ринкова ціна ${m.name} б/у в Україні: медіана ${uah(s.used.median)} за 30 днів. Графік цін і свіжі оголошення, дешевші за ринок.`,
    alternates: { canonical: `/ceny/${m.id}` },
  };
}

export default async function ModelPricePage({ params, searchParams }: Props) {
  const m = getModel((await params).slug);
  if (!m) notFound();
  const { range } = await searchParams;
  const user = await currentUser();
  const pro = isPro(user);
  const at = now();
  const wantDays = range === "90" ? 90 : 30;
  const days = Math.min(wantDays, pro ? PLAN.pro.historyDays : PLAN.free.historyDays);
  const s = modelSummary(m.id, at);
  const hist = priceHistory(m.id, "used", days, at);
  const deals = modelDeals(m.id, at - (pro ? 0 : PLAN.free.feedDelayMs));
  const first = hist[0]?.median,
    last = hist[hist.length - 1]?.median;
  const change = first && last ? Math.round(((last - first) / first) * 1000) / 10 : null;

  return (
    <>
      <Link href="/ceny" className="backlink">
        <Icon name="back" size={20} /> Усі ціни
      </Link>
      <div className="page-head">
        <span className="kicker">{categoryOf(m.category).name}</span>
        <h1>Скільки коштує {m.name} б/у сьогодні</h1>
        <p>Станом на {dateUk(at)} Розраховано з реальних оголошень, крайні значення відкинуто.</p>
      </div>

      <div className="detail">
        <section className="card green price-hero" aria-label="Ринкова ціна">
          <div className="small muted">Медіана б/у за 30 днів</div>
          <div className="big num" data-testid="model-median">
            {uah(s.used.median)}
          </div>
          <div className="delta">{change == null ? "Замало даних для тренду" : change < 0 ? `Подешевшала на ${String(Math.abs(change)).replace(".", ",")}% за ${days} днів` : change > 0 ? `Подорожчала на ${String(change).replace(".", ",")}% за ${days} днів` : "Ціна стабільна"}</div>
          <dl className="kv small">
            <div>
              <dt>Нова (медіана)</dt>
              <dd className="num">{uah(s.fresh.median ?? m.newPrice ?? null)}</dd>
            </div>
            <div>
              <dt>Оголошень за 30 днів</dt>
              <dd className="num">{s.used.count + s.fresh.count}</dd>
            </div>
            <div>
              <dt>Активних зараз</dt>
              <dd className="num">{s.active}</dd>
            </div>
          </dl>
        </section>

        <section className="card stack-sm" aria-labelledby="h-hist">
          <div className="row between wrap">
            <h2 id="h-hist" className="h3">
              Історія ціни
            </h2>
            <div className="segmented" role="group" aria-label="Період">
              <Link href={`/ceny/${m.id}`} className={`seg-link ${days === 30 ? "on" : ""}`} aria-current={days === 30 ? "true" : undefined}>
                30 днів
              </Link>
              <Link href={pro ? `/ceny/${m.id}?range=90` : "/pro"} className={`seg-link ${days === 90 ? "on" : ""}`} aria-current={days === 90 ? "true" : undefined}>
                90 днів {pro ? "" : "· Pro"}
              </Link>
            </div>
          </div>
          <PriceChart points={hist} label={`Медіана цін ${m.name} б/у`} />
        </section>

        <section className="span stack-sm" aria-labelledby="h-deals">
          <div className="row between wrap">
            <h2 id="h-deals" className="h2">
              Знахідки зараз
            </h2>
            <Link href={`/bazhannia?model=${m.id}&max=${Math.round(((s.used.median ?? m.basePrice) * 0.85) / 100) * 100}`} className="btn ghost sm">
              <Icon name="bell" size={18} /> Повідомити про знахідку
            </Link>
          </div>
          {deals.length ? (
            <div className="grid-cards">
              {deals.map((l) => (
                <DealCard key={l.id} l={l} at={at} />
              ))}
            </div>
          ) : (
            <p className="card soft muted">Зараз немає оголошень, суттєво дешевших за ринок. Додайте бажання — ми напишемо, щойно з'явиться.</p>
          )}
        </section>

        <section className="span card prose" aria-labelledby="h-faq">
          <h2 id="h-faq">Як ми рахуємо ціну</h2>
          <p>
            Беремо всі оголошення {m.name} за останні 30 днів, відкидаємо по 10% найдешевших і найдорожчих (обмін, помилки, «торг») і рахуємо медіану. Для оцінки потрібно щонайменше 8 оголошень.
          </p>
          <p>Оголошення, дешевше за медіану на 15% і більше, вважаємо знахідкою. Дешевше на 45%+ — позначаємо як підозріле: так часто виглядає шахрайство.</p>
        </section>
      </div>
    </>
  );
}
