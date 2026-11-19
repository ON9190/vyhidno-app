import Link from "next/link";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { PRICES } from "@/lib/plan";
import { dateUk } from "@/lib/format";
import { CheckoutButton } from "@/components/Checkout";
import { Icon } from "@/components/Icon";
import { DealCard } from "@/components/DealCard";
import { now } from "@/lib/db";
import { PLAN } from "@/lib/plan";
import { hiddenFreshDeals } from "@/lib/listings";
import { marketStats, topDeals } from "@/lib/insights";
import { uah, plural } from "@/lib/format";

export const metadata: Metadata = {
  title: "Вигідно Pro",
  description: "Сповіщення про знахідки кожні 5 хвилин, необмежені бажання і підбір збірок. 79 ₴ на місяць.",
};

const ROWS: [string, string, string][] = [
  ["Стрічка знахідок", "із затримкою 60 хв", "у реальному часі"],
  ["Бажання зі сповіщеннями", "до 3", "без обмежень"],
  ["Швидкість сповіщень", "до 1 години", "до 5 хвилин"],
  ["Підбір збірки під гру", "1 на місяць", "без обмежень"],
  ["Історія цін", "30 днів", "90 днів"],
];

export default async function ProPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { paid } = await searchParams;
  const user = await currentUser();
  const pro = isPro(user);
  const yearMonthly = Math.round((PRICES.year.amount / 12) * 10) / 10;
  const saving = Math.round((1 - PRICES.year.amount / (PRICES.month.amount * 12)) * 100);
  const at = now();
  const stats = marketStats(at);
  const fresh = hiddenFreshDeals(at - PLAN.free.feedDelayMs);
  const [deal] = topDeals(at - PLAN.free.feedDelayMs, 1);
  const payback = stats.avgSaving ? Math.round((stats.avgSaving / PRICES.year.amount) * 10) / 10 : 0;

  return (
    <div className="stack">
      {paid ? (
        <p className="alert ok" role="status">
          Дякуємо! Оплата пройшла, Pro активовано.
        </p>
      ) : null}
      <section className="pro-hero pro-hero-2" data-enter>
        <div className="ph-text">
          <span className="kicker">Вигідно Pro</span>
          <h1>Знахідки без затримки</h1>
          <p>Найвигідніші деталі продають швидко. Pro показує нові знахідки одразу і надсилає сповіщення протягом 5 хвилин, а не через годину.</p>
          {pro && user ? (
            <p className="pill" data-testid="pro-status">
              Pro активний до {dateUk(user.pro_until)}
            </p>
          ) : fresh > 0 ? (
            <p className="ph-fresh">
              <span className="live-dot" aria-hidden="true" />
              Зараз {fresh} {plural(fresh, "свіжа знахідка", "свіжі знахідки", "свіжих знахідок")} — лише в Pro
            </p>
          ) : null}
        </div>
        {deal ? (
          <div className="speed" aria-labelledby="h-speed">
            <h2 id="h-speed" className="speed-h">
              Одна знахідка — два плани
            </h2>
            <div className="speed-card">
              <DealCard l={deal} at={at} />
            </div>
            <ol className="speed-line">
              <li>
                <span className="sp-t num">0 хв</span>
                <span className="sp-dot" aria-hidden="true" />
                <span>Оголошення з&apos;явилося на сайті</span>
              </li>
              <li className="sp-pro">
                <span className="sp-t num">5 хв</span>
                <span className="sp-dot" aria-hidden="true" />
                <span>
                  <b>Pro</b> — сповіщення на телефон
                </span>
              </li>
              <li className="sp-free">
                <span className="sp-t num">60 хв</span>
                <span className="sp-dot" aria-hidden="true" />
                <span>
                  <b>Безкоштовно</b> — знахідка з&apos;являється в стрічці
                </span>
              </li>
            </ol>
          </div>
        ) : null}
      </section>

      {stats.avgSaving ? (
        <section className="payback" aria-labelledby="h-payback">
          <h2 id="h-payback" className="h2">
            Pro окупається з першої знахідки
          </h2>
          <div className="pb-row">
            <div className="pb-cell">
              <span className="pb-label">Середня вигода знахідки за 30 днів</span>
              <span className="pb-num num good">{uah(stats.avgSaving)}</span>
            </div>
            <span className="pb-vs" aria-hidden="true">
              ≈ {String(payback).replace(".", ",")}×
            </span>
            <div className="pb-cell">
              <span className="pb-label">Рік Pro</span>
              <span className="pb-num num">{uah(PRICES.year.amount)}</span>
            </div>
          </div>
        </section>
      ) : null}

      <section className="plans" aria-label="Тарифи">
        <div className="plan best">
          <span className="pill navy badge">−{saving}%</span>
          <div className="h3">Рік</div>
          <div className="price num">{PRICES.year.amount} ₴</div>
          <p className="small muted">≈ {String(yearMonthly).replace(".", ",")} ₴ на місяць. Одна вдала покупка окупає рік.</p>
          <CheckoutButton period="year" loggedIn={!!user} primary label={pro ? "Продовжити на рік" : "Обрати рік"} />
        </div>
        <div className="plan">
          <div className="h3">Місяць</div>
          <div className="price num">{PRICES.month.amount} ₴</div>
          <p className="small muted">Без автосписань: оплачуєте, коли треба.</p>
          <CheckoutButton period="month" loggedIn={!!user} label={pro ? "Продовжити на місяць" : "Обрати місяць"} />
        </div>
      </section>

      <section className="card" aria-labelledby="h-cmp">
        <h2 id="h-cmp" className="h2">
          Що входить
        </h2>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Порівняння планів">
          <table className="compare">
            <thead>
              <tr>
                <th scope="col">Можливість</th>
                <th scope="col">Безкоштовно</th>
                <th scope="col">Pro</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([a, b, c]) => (
                <tr key={a}>
                  <th scope="row" className="h3 row-head">
                    {a}
                  </th>
                  <td data-label="Безкоштовно">{b}</td>
                  <td data-label="Pro">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card faq" aria-labelledby="h-faq">
        <h2 id="h-faq" className="h2">
          Питання
        </h2>
        <details>
          <summary>Чи буде автоматичне списання?</summary>
          <p>Ні. Ви платите за місяць або рік наперед. Коли термін закінчиться, акаунт просто повернеться до безкоштовного плану.</p>
        </details>
        <details>
          <summary>Як працює оплата?</summary>
          <p>Через захищену сторінку платіжного провайдера. Дані картки ми не бачимо і не зберігаємо.</p>
        </details>
        <details>
          <summary>Чи можна повернути гроші?</summary>
          <p>Так, протягом 14 днів після оплати, якщо сервіс вам не підійшов. Напишіть нам зі сторінки профілю.</p>
        </details>
      </section>
      {!user ? (
        <p className="small muted">
          <Link href="/reiestratsiia?next=/pro" className="link">
            Створіть акаунт
          </Link>
          , щоб оформити Pro.
        </p>
      ) : null}
      <p className="tiny muted row">
        <Icon name="shield" size={16} /> Платежі обробляє платіжний провайдер. Ми зберігаємо лише статус оплати.
      </p>
    </div>
  );
}
