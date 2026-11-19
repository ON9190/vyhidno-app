import Link from "next/link";
import { currentUser, isPro } from "@/lib/auth";
import { feed, feedSummary, hiddenFreshDeals } from "@/lib/listings";
import { CATEGORIES, REGIONS, type Category } from "@/lib/catalog";
import { PLAN } from "@/lib/plan";
import { DealCard } from "@/components/DealCard";
import { Icon } from "@/components/Icon";
import { RegionSelect } from "@/components/RegionSelect";
import { now } from "@/lib/db";
import { plural } from "@/lib/format";

const PER_PAGE = 24;

export default async function FeedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const cat = (CATEGORIES.some((c) => c.id === str("cat")) ? str("cat") : "all") as Category | "all";
  const region = REGIONS.some((r) => r.id === str("region")) ? str("region") : "all";
  const q = str("q").slice(0, 60);
  const page = Math.max(1, Math.min(50, parseInt(str("page") || "1", 10) || 1));

  const user = await currentUser();
  const pro = isPro(user);
  const at = now();
  const visibleBefore = at - (pro ? PLAN.pro.feedDelayMs : PLAN.free.feedDelayMs);
  const { items, total } = feed({ category: cat, region, q, visibleBefore, limit: PER_PAGE, offset: (page - 1) * PER_PAGE });
  const hidden = pro ? 0 : hiddenFreshDeals(visibleBefore);
  const sum = feedSummary(visibleBefore);

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(cat !== "all" && { cat }), ...(region !== "all" && { region }), ...(q && { q }), ...patch });
    for (const [k, v] of [...p]) if (!v || v === "all" || (k === "page" && v === "1")) p.delete(k);
    const s = p.toString();
    return s ? `/znakhidky?${s}` : "/znakhidky";
  };

  return (
    <>
      <div className="page-head feed-head" data-enter>
        <h1>Деталі ПК, дешевші за ринок</h1>
        <p>Відеокарти, процесори й пам'ять з оголошень по Україні. Найвигідніші — нагорі.</p>
        {sum.count ? (
          <dl className="facts">
            <div>
              <dt>За тиждень</dt>
              <dd className="num">
                {sum.count} {plural(sum.count, "знахідка", "знахідки", "знахідок")}
              </dd>
            </div>
            <div>
              <dt>Середня вигода</dt>
              <dd className="num good">−{sum.avgPct}% від ринку</dd>
            </div>
          </dl>
        ) : null}
      </div>

      <form className="feed-tools" action="/znakhidky" method="get" role="search">
        <div className="line">
          <label className="search">
            <span className="sr-only">Пошук моделі</span>
            <Icon name="search" size={20} />
            <input className="input" type="search" name="q" defaultValue={q} placeholder="Пошук моделі, напр. RTX 3060" autoComplete="off" enterKeyHint="search" maxLength={60} />
          </label>
          <RegionSelect value={region} />
        </div>
        {cat !== "all" ? <input type="hidden" name="cat" value={cat} /> : null}
        <nav className="chips" aria-label="Категорії">
          <Link className="chip" href={qs({ cat: "all", page: "1" })} aria-current={cat === "all" ? "true" : undefined}>
            Усі
          </Link>
          {CATEGORIES.map((c) => (
            <Link key={c.id} className="chip" href={qs({ cat: c.id, page: "1" })} aria-current={cat === c.id ? "true" : undefined}>
              {c.name}
            </Link>
          ))}
        </nav>
      </form>

      {hidden > 0 ? (
        <section className="lock-banner" aria-label="Свіжі знахідки в Pro">
          <span className="lock-ico">
            <Icon name="lock" />
          </span>
          <div>
            <div className="t">
              Ще {hidden} {plural(hidden, "свіжа знахідка", "свіжі знахідки", "свіжих знахідок")} за останню годину
            </div>
            <p>У безкоштовному плані стрічка показується із затримкою 60 хв. Найкращі деталі за цей час уже встигають продати.</p>
          </div>
          <Link href="/pro" className="btn primary">
            Бачити одразу
          </Link>
        </section>
      ) : null}

      <p className="small muted" aria-live="polite" data-testid="feed-count">
        {total && (cat !== "all" || region !== "all" || q) ? `${total} ${plural(total, "знахідка", "знахідки", "знахідок")}` : ""}
      </p>
      <div className="grid-cards">
        {items.map((l) => (
          <DealCard key={l.id} l={l} at={at} />
        ))}
      </div>
      {!items.length ? (
        <div className="empty">
          <div className="h3">Поки нічого не знайшли</div>
          <p>Спробуйте іншу категорію чи регіон — або додайте бажання, і ми повідомимо, щойно з'явиться.</p>
          <p className="row center-row">
            <Link href="/bazhannia" className="btn dark">
              Додати бажання
            </Link>
          </p>
        </div>
      ) : null}

      {total > PER_PAGE ? (
        <nav className="pager" aria-label="Сторінки">
          {page > 1 ? (
            <Link className="btn ghost" href={qs({ page: String(page - 1) })}>
              ← Назад
            </Link>
          ) : null}
          <span className="btn ghost" aria-current="page">
            {page} / {Math.ceil(total / PER_PAGE)}
          </span>
          {page * PER_PAGE < total ? (
            <Link className="btn ghost" href={qs({ page: String(page + 1) })}>
              Далі →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
