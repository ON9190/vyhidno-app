import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { listNotifications } from "@/lib/notify";
import { ago } from "@/lib/format";
import { MarkRead } from "@/components/MarkRead";

export const metadata: Metadata = { title: "Сповіщення", robots: { index: false } };

export default async function NotificationsPage() {
  const user = await currentUser();
  if (!user) redirect("/vkhid?next=/spovishchennia");
  const items = listNotifications(user.id);
  const hasUnread = items.some((n) => !n.read_at);
  return (
    <>
      <div className="page-head">
        <h1>Сповіщення</h1>
        <p>Знахідки за вашими бажаннями.</p>
      </div>
      {hasUnread ? <MarkRead /> : null}
      {items.length ? (
        <ul className="list-plain" data-testid="notif-list">
          {items.map((n) => (
            <li key={n.id}>
              <Link href={`/l/${n.listing_id}`} className={`notif ${n.read_at ? "" : "unread"}`}>
                <span className="u" aria-hidden="true" />
                <span>
                  <span className="h3 notif-title">{n.title}</span>
                  <span className="small muted notif-body">
                    {n.body} {n.gone_at ? "· уже продано" : ""}
                  </span>
                  <span className="tiny muted">{ago(n.delivered_at)}</span>
                  {!n.read_at ? <span className="sr-only">(нове)</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card soft empty">
          <div className="h3">Поки тихо</div>
          <p>Додайте бажання — і тут з'являться знахідки.</p>
          <p className="row center-row">
            <Link href="/bazhannia" className="btn dark">
              До бажань
            </Link>
          </p>
        </div>
      )}
    </>
  );
}
