import webpush from "web-push";
import { db, now, DAY } from "./db";
import { PLAN } from "./plan";

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function configure() {
  if (configured || !pushConfigured()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  configured = true;
}

type Sender = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<{ statusCode: number }>;
let sender: Sender = async (sub, payload) => {
  configure();
  return webpush.sendNotification(sub, payload, { TTL: 3600, urgency: "high" });
};
/** Для тестів. */
let customSender = false;
export function setPushSender(s: Sender) {
  sender = s;
  customSender = true;
}

/**
 * Доставляє сповіщення, у яких настав час: робить їх видимими в застосунку
 * і надсилає push (не більше PLAN.maxPushPerDay на користувача за добу).
 */
export async function deliverDue(at = now()): Promise<{ delivered: number; pushed: number }> {
  const due = db()
    .prepare(
      `SELECT n.*, l.gone_at FROM notifications n JOIN listings l ON l.id = n.listing_id
       WHERE n.delivered_at IS NULL AND n.deliver_after <= ? ORDER BY n.deliver_after LIMIT 500`
    )
    .all(at) as { id: number; user_id: number; listing_id: number; title: string; body: string; gone_at: number | null }[];
  let delivered = 0,
    pushed = 0;
  const markDelivered = db().prepare("UPDATE notifications SET delivered_at = ? WHERE id = ?");
  const markPushed = db().prepare("UPDATE notifications SET pushed = 1 WHERE id = ?");
  const drop = db().prepare("DELETE FROM notifications WHERE id = ?");
  const pushedToday = db().prepare("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND pushed = 1 AND delivered_at > ?");
  const subs = db().prepare("SELECT * FROM push_subscriptions WHERE user_id = ?");
  const delSub = db().prepare("DELETE FROM push_subscriptions WHERE id = ?");

  for (const n of due) {
    if (n.gone_at) {
      drop.run(n.id); // оголошення вже зникло — не дратуємо користувача
      continue;
    }
    markDelivered.run(at, n.id);
    delivered++;
    const today = (pushedToday.get(n.user_id, at - DAY) as { n: number }).n;
    if (today >= PLAN.maxPushPerDay) continue;
    const list = subs.all(n.user_id) as { id: number; endpoint: string; p256dh: string; auth: string }[];
    if (!list.length || (!pushConfigured() && !customSender)) continue;
    const payload = JSON.stringify({ title: n.title, body: n.body, url: `/l/${n.listing_id}`, tag: `l${n.listing_id}` });
    let any = false;
    for (const s of list) {
      try {
        await sender({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        any = true;
      } catch (e: unknown) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) delSub.run(s.id); // підписку відкликано
      }
    }
    if (any) {
      markPushed.run(n.id);
      pushed++;
    }
  }
  return { delivered, pushed };
}

export function listNotifications(userId: number, limit = 30) {
  return db()
    .prepare(
      `SELECT n.id, n.title, n.body, n.delivered_at, n.read_at, n.listing_id, l.gone_at
       FROM notifications n JOIN listings l ON l.id = n.listing_id
       WHERE n.user_id = ? AND n.delivered_at IS NOT NULL ORDER BY n.delivered_at DESC LIMIT ?`
    )
    .all(userId, limit) as { id: number; title: string; body: string; delivered_at: number; read_at: number | null; listing_id: number; gone_at: number | null }[];
}

export function unreadCount(userId: number) {
  return (db().prepare("SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND delivered_at IS NOT NULL AND read_at IS NULL").get(userId) as { n: number }).n;
}

export function markAllRead(userId: number) {
  db().prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND delivered_at IS NOT NULL AND read_at IS NULL").run(now(), userId);
}

export function saveSubscription(userId: number, sub: { endpoint: string; p256dh: string; auth: string }) {
  db()
    .prepare(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`
    )
    .run(userId, sub.endpoint, sub.p256dh, sub.auth, now());
}

export function removeSubscription(userId: number, endpoint: string) {
  db().prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").run(userId, endpoint);
}
