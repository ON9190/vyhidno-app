import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser, isPro } from "@/lib/auth";
import { isAdmin, overview, users, payments, listingsForReview, recentLog } from "@/lib/admin";
import { getModel, regionName } from "@/lib/catalog";
import { now } from "@/lib/db";
import { uah, num, ago, dateUk } from "@/lib/format";
import { ProControls, HideControl } from "@/components/AdminActions";
import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Адмінка", robots: { index: false, follow: false } };

const TABS = [
  ["overview", "Огляд"],
  ["users", "Користувачі"],
  ["payments", "Оплати"],
  ["listings", "Оголошення"],
  ["log", "Журнал"],
] as const;
type Tab = (typeof TABS)[number][0];

const STATUS: Record<string, string> = { success: "оплачено", created: "створено", processing: "в обробці", failure: "помилка", expired: "прострочено", reversed: "повернено" };
const ACTION: Record<string, string> = { pro_grant: "Видав Pro", pro_revoke: "Зняв Pro", listing_hide: "Приховав оголошення", listing_restore: "Повернув оголошення" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await currentUser();
  // не адміну сторінки «не існує»
  if (!isAdmin(user)) notFound();
  const sp = await searchParams;
  const tab: Tab = (TABS.some(([t]) => t === sp.tab) ? sp.tab : "overview") as Tab;
  const at = now();

  return (
    <>
      <div className="page-head">
        <span className="kicker">Адмінка</span>
        <h1>{TABS.find(([t]) => t === tab)![1]}</h1>
      </div>
      <nav className="chips adm-tabs" aria-label="Розділи адмінки">
        {TABS.map(([t, label]) => (
          <Link key={t} href={t === "overview" ? "/admin" : `/admin?tab=${t}`} className="chip" aria-current={t === tab ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {tab === "overview" ? <Overview at={at} /> : null}
      {tab === "users" ? <Users q={(sp.q ?? "").slice(0, 80)} at={at} /> : null}
      {tab === "payments" ? <Payments /> : null}
      {tab === "listings" ? <Listings show={sp.show === "hidden" || sp.show === "deals" ? sp.show : "suspicious"} at={at} /> : null}
      {tab === "log" ? <Log /> : null}
    </>
  );
}

function Overview({ at }: { at: number }) {
  const o = overview(at);
  const stale = o.lastListing ? at - o.lastListing > 2 * 60 * 60_000 : true;
  const tiles: [string, string, string?][] = [
    ["Користувачів", num(o.users), `+${num(o.users7)} за тиждень`],
    ["Pro зараз", num(o.pro), o.users ? `${Math.round((o.pro / o.users) * 100)}% від усіх` : undefined],
    ["Дохід за 30 днів", uah(o.revenue30), `${num(o.paid30)} оплат`],
    ["Бажань", num(o.wishes), `${num(o.push)} пристроїв із push`],
    ["Активних оголошень", num(o.active), `${num(o.deals24)} знахідок за добу`],
    ["Сповіщень за добу", num(o.notif24)],
  ];
  return (
    <div className="stack">
      <div className="adm-tiles">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="adm-tile">
            <span className="adm-label">{label}</span>
            <span className="adm-value num">{value}</span>
            {sub ? <span className="small muted">{sub}</span> : null}
          </div>
        ))}
      </div>
      <section className={`card ${stale ? "adm-warn" : ""}`} aria-labelledby="h-src">
        <h2 id="h-src" className="h3">
          Джерело даних
        </h2>
        <p className="small">
          {o.lastListing ? (
            <>
              Останнє оголошення надійшло <b>{ago(o.lastListing, at)}</b>.{" "}
              {stale ? "Понад 2 години без нових оголошень: перевірте, чи працює воркер (npm run worker)." : "Воркер працює."}
            </>
          ) : (
            "Оголошень ще немає. Запустіть воркер: npm run worker."
          )}
        </p>
      </section>
      {o.suspicious ? (
        <section className="card adm-warn" aria-labelledby="h-sus">
          <h2 id="h-sus" className="h3">
            Підозрілі оголошення: {o.suspicious}
          </h2>
          <p className="small">Надто дешеві оголошення часто виявляються шахрайством. Перегляньте їх і приховайте зайве.</p>
          <p>
            <Link href="/admin?tab=listings" className="more-link">
              Переглянути підозрілі <span aria-hidden="true">→</span>
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Users({ q, at }: { q: string; at: number }) {
  const list = users(q, 100);
  return (
    <div className="stack">
      <form className="adm-search" action="/admin" method="get" role="search">
        <input type="hidden" name="tab" value="users" />
        <label className="search">
          <span className="sr-only">Пошук за email</span>
          <Icon name="search" size={20} />
          <input className="input" type="search" name="q" defaultValue={q} placeholder="Пошук за email" autoComplete="off" maxLength={80} />
        </label>
        <button className="btn dark" type="submit">
          Знайти
        </button>
      </form>
      <p className="small muted">{list.length ? `Показано ${list.length}` : "Нікого не знайдено"}</p>
      <div className="adm-list">
        {list.map((u) => {
          const pro = isPro(u, at);
          return (
            <article key={u.id} className="adm-row" data-testid="admin-user">
              <div className="adm-main">
                <div className="adm-title">
                  {u.email} {pro ? <span className="pill">Pro до {dateUk(u.pro_until)}</span> : null}
                </div>
                <div className="small muted">
                  #{u.id} · з {dateUk(u.created_at)} · {regionName(u.region)} · бажань: {u.wishes} · оплачено: {uah(u.paid)}
                </div>
              </div>
              <ProControls userId={u.id} email={u.email} pro={pro} />
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Payments() {
  const list = payments(100);
  if (!list.length) return <div className="empty">Оплат ще не було.</div>;
  return (
    <div className="card">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Оплати">
        <table className="compare adm-table">
          <thead>
            <tr>
              <th scope="col">Дата</th>
              <th scope="col">Користувач</th>
              <th scope="col">Період</th>
              <th scope="col">Сума</th>
              <th scope="col">Статус</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td data-label="Дата">{dateUk(p.created_at)}</td>
                <td data-label="Користувач">{p.email}</td>
                <td data-label="Період">{p.period === "year" ? "рік" : "місяць"}</td>
                <td data-label="Сума" className="num">
                  {uah(p.amount)}
                </td>
                <td data-label="Статус">
                  <span className={`pill ${p.status === "success" ? "" : p.status === "failure" || p.status === "expired" ? "red" : "grey"}`}>{STATUS[p.status] ?? p.status}</span>
                  {p.provider === "demo" ? <span className="tiny muted"> демо</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Listings({ show, at }: { show: "suspicious" | "deals" | "hidden"; at: number }) {
  const list = listingsForReview(show, 100);
  const tabs: [typeof show, string][] = [
    ["suspicious", "Підозрілі"],
    ["deals", "Знахідки"],
    ["hidden", "Приховані"],
  ];
  return (
    <div className="stack">
      <nav className="seg adm-seg" aria-label="Фільтр оголошень">
        {tabs.map(([s, label]) => (
          <Link key={s} href={s === "suspicious" ? "/admin?tab=listings" : `/admin?tab=listings&show=${s}`} aria-current={s === show ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {!list.length ? <div className="empty">Тут порожньо.</div> : null}
      <div className="adm-list">
        {list.map((l) => {
          const m = getModel(l.model_id);
          return (
            <article key={l.id} className="adm-row" data-testid="admin-listing">
              <div className="adm-main">
                <div className="adm-title">
                  <Link href={`/l/${l.id}`} className="link">
                    {m?.name ?? l.title}
                  </Link>{" "}
                  <span className="num">{uah(l.price)}</span>
                  {l.median_at_post ? <span className="small muted"> · ринок {uah(l.median_at_post)}</span> : null}
                  {l.discount_pct ? <span className={`pill ${l.flag === "suspicious" ? "amber" : ""}`}>−{Math.round(l.discount_pct)}%</span> : null}
                </div>
                <div className="small muted">
                  #{l.id} · {l.title} · {l.city} · {ago(l.posted_at, at)} · продавець: {l.seller_listings ?? "—"} оголошень
                </div>
              </div>
              <HideControl id={l.id} hidden={!!l.hidden_at} />
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Log() {
  const list = recentLog(100);
  if (!list.length) return <div className="empty">Дій ще не було.</div>;
  const at = now();
  return (
    <div className="adm-list">
      {list.map((e) => (
        <div key={e.id} className="adm-row">
          <div className="adm-main">
            <div className="adm-title">
              {ACTION[e.action] ?? e.action}: {e.target} {e.detail ? <span className="small muted">({e.detail})</span> : null}
            </div>
            <div className="small muted">
              {e.admin_email} · {ago(e.created_at, at)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
