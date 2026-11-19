import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import type { Metadata } from "next";
import { now } from "@/lib/db";
import { PLAN, PRICES } from "@/lib/plan";
import { priceHistory } from "@/lib/listings";
import { getModel, MODELS } from "@/lib/catalog";
import { Icon } from "@/components/Icon";
import { marketStats, topDeals, medians } from "@/lib/insights";
import { uah, num, plural } from "@/lib/format";
import { PhoneMock, PushStack, WishMock } from "@/components/Mocks";
import { PriceChart, Sparkline } from "@/components/PriceChart";
import { Chapters } from "@/components/Chapters";

export const metadata: Metadata = {
  title: "Радар цін на вживані деталі ПК",
  description: "Стежимо за оголошеннями по Україні, рахуємо ринкову ціну моделі й надсилаємо сповіщення, коли відеокарта чи процесор продається дешевше ринку.",
};

const POPULAR = ["rtx-3060", "rtx-4060", "rx-6600", "ryzen-5-5600", "i5-12400f", "ram-32-ddr4"];

export default async function HomePage() {
  // хто вже увійшов — одразу в стрічку знахідок
  if (await currentUser()) redirect("/znakhidky");
  const at = now();
  const visibleBefore = at - PLAN.free.feedDelayMs;
  const stats = marketStats(at);
  const deals = topDeals(visibleBefore, 3);
  const lead = deals[0];
  const leadModel = getModel(lead?.model_id);
  const history = leadModel ? priceHistory(leadModel.id, lead.condition, 30, at) : [];
  const tiles = medians(POPULAR, at).map((t) => ({ ...t, hist: priceHistory(t.id, "used", 30, at) }));
  const proYear = PRICES.year.amount;
  const freeMin = Math.round(PLAN.free.notifyDelayMs / 60_000);

  return (
    <>
      <section className="site-hero" aria-labelledby="h-hero">
        <div className="wrap hero-grid">
          <div className="hero-text" data-enter>
            <h1 id="h-hero">Радар цін на вживані деталі ПК</h1>
            <p className="hero-lead">
              Стежимо за оголошеннями по Україні, рахуємо ринкову ціну кожної моделі й надсилаємо сповіщення, коли відеокарта чи процесор продається на 15% дешевше.
            </p>
            {stats.deals30 ? (
              <p className="hero-fact">
                За 30 днів: <b className="num">{num(stats.deals30)}</b> {plural(stats.deals30, "знахідка", "знахідки", "знахідок")}, у середньому{" "}
                <b className="num">{uah(stats.avgSaving)}</b> дешевше ринку.
              </p>
            ) : null}
            <div className="hero-actions">
              <Link href="/reiestratsiia" className="btn primary">
                Створити акаунт
              </Link>
              <Link href="/znakhidky" className="btn ghost">
                Переглянути знахідки
              </Link>
            </div>
          </div>
          <div className="hero-visual">
            <div className="radar" aria-hidden="true">
              <span className="radar-ring r1" />
              <span className="radar-ring r2" />
              <span className="radar-ring r3" />
              <span className="radar-sweep" />
              <span className="blip b1" />
              <span className="blip b2" />
              <span className="blip b3" />
            </div>
            <PhoneMock deals={deals} at={at} />
          </div>
        </div>
      </section>

      {lead && leadModel ? (
        <Chapters
          title="Як працює радар"
          steps={[
            {
              title: "Додаєте модель і ціну",
              text: `Наприклад, ${leadModel.name} до ${uah(Math.round(lead.median_at_post! * 0.85 / 100) * 100)}. Можна обрати стан і регіон.`,
              visual: <WishMock model={leadModel.name} max={Math.round((lead.median_at_post! * 0.85) / 100) * 100} />,
            },
            {
              title: "Рахуємо ринкову ціну",
              text: "Беремо оголошення моделі за 30 днів, відкидаємо крайні 10% і знаходимо медіану. Дешевше на 15% вважаємо знахідкою.",
              visual: (
                <div className="mock-card">
                  <div className="mock-h">{leadModel.name}, 30 днів</div>
                  <PriceChart points={history} mark={{ day: lead.posted_at, price: lead.price }} label={`Медіана цін ${leadModel.name}`} />
                </div>
              ),
            },
            {
              title: "Надсилаємо сповіщення",
              text: `Push приходить на телефон чи комп'ютер. З Pro за 5 хвилин, без Pro до ${freeMin} хвилин.`,
              visual: <PushStack deals={deals} at={at} />,
            },
          ]}
        />
      ) : null}

      <section className="site-sec prices-sec" aria-labelledby="h-prices">
        <div className="wrap">
          <h2 id="h-prices">Ринкові ціни сьогодні</h2>
          <p className="sec-lead">
            Медіана б/у за 30 днів, порахована з <span className="num">{num(stats.listings90)}</span> оголошень за 90 днів. Відкрийте модель, щоб побачити графік і свіжі знахідки.
          </p>
          <div className="price-tiles">
            {tiles.map((t) => (
              <Link key={t.id} href={`/ceny/${t.id}`} className="price-tile">
                <span className="pt-name">{t.name}</span>
                <span className="pt-price num">{uah(t.median)}</span>
                <Sparkline points={t.hist} />
                <span className="pt-go" aria-hidden="true">
                  →
                </span>
              </Link>
            ))}
          </div>
          <p>
            <Link href="/ceny" className="more-link">
              Переглянути всі ціни <span aria-hidden="true">→</span>
            </Link>
          </p>
        </div>
      </section>

      <section className="site-sec pro-sec" aria-labelledby="h-pro">
        <div className="wrap">
          <h2 id="h-pro">Pro окупається з першої знахідки</h2>
          <p className="sec-lead">Pro бачить знахідки без затримки і отримує сповіщення протягом 5 хвилин. Безкоштовний план отримує їх через годину.</p>
          <div className="pro-compare">
            <div className="pc-card">
              <div className="pc-label">Середня вигода знахідки за 30 днів</div>
              <div className="pc-num num good">{uah(stats.avgSaving)}</div>
              <div className="pc-bar">
                <span style={{ width: "100%" }} />
              </div>
            </div>
            <div className="pc-card">
              <div className="pc-label">Рік Pro</div>
              <div className="pc-num num">{uah(proYear)}</div>
              <div className="pc-bar">
                <span className="navy" style={{ width: `${Math.min(100, Math.round((proYear / Math.max(1, stats.avgSaving)) * 100))}%` }} />
              </div>
            </div>
            <div className="pc-card race">
              <div className="pc-label">Від появи оголошення до сповіщення</div>
              <div className="race-row">
                <span className="race-name">Pro</span>
                <span className="race-track">
                  <span className="race-fill pro" />
                </span>
                <span className="race-t num">5 хв</span>
              </div>
              <div className="race-row">
                <span className="race-name">Безкоштовно</span>
                <span className="race-track">
                  <span className="race-fill free" />
                </span>
                <span className="race-t num">{freeMin} хв</span>
              </div>
            </div>
          </div>
          <Link href="/pro" className="btn dark">
            Порівняти плани
          </Link>
        </div>
      </section>

      <footer className="site-sec closing" aria-labelledby="h-close">
        <div className="wrap">
          <div className="close-top">
            <h2 id="h-close">Знахідки за вашими бажаннями</h2>
            <p className="sec-lead">Три бажання зі сповіщеннями безкоштовно. Для реєстрації потрібні лише email і пароль.</p>
            <Link href="/reiestratsiia" className="btn primary">
              Створити акаунт
            </Link>
          </div>
          <ul className="close-list">
            <li>
              <Icon name="heart" size={22} />
              <span>
                <b>3 бажання</b> зі сповіщеннями на телефон і комп&apos;ютер
              </span>
            </li>
            <li>
              <Icon name="chart" size={22} />
              <span>
                <b>Ціни {MODELS.length} моделей</b> за 30 днів із графіком
              </span>
            </li>
            <li>
              <Icon name="cpu" size={22} />
              <span>
                <b>Збірка під гру</b> з актуальних оголошень раз на місяць
              </span>
            </li>
          </ul>
          <div className="close-links">
            <nav aria-label="Посилання">
              <Link href="/znakhidky">Знахідки</Link>
              <Link href="/ceny">Ціни на деталі</Link>
              <Link href="/zbirka">Збірка під гру</Link>
              <Link href="/pro">Pro</Link>
              <Link href="/umovy">Умови</Link>
              <Link href="/pryvatnist">Конфіденційність</Link>
            </nav>
            <span>© {new Date().getFullYear()} Вигідно</span>
          </div>
        </div>
      </footer>
    </>
  );
}
