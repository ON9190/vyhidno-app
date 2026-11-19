import { db, now, DAY } from "./db";
import type { User } from "./auth";
import type { Listing } from "./listings";

/**
 * Адмінка. Хто адмін — задається лише на сервері змінною ADMIN_EMAILS (через кому),
 * а не прапорцем у базі: так роль не можна видати собі через сайт чи помилку в API.
 */
export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}
export const isAdmin = (u: Pick<User, "email"> | null | undefined) => !!u && adminEmails().has(u.email.toLowerCase());

function log(admin: Pick<User, "email">, action: string, target: string, detail = "") {
  db().prepare("INSERT INTO admin_log (admin_email, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?)").run(admin.email, action, target, detail, now());
}

export function overview(at = now()) {
  const one = (sql: string, ...p: unknown[]) => (db().prepare(sql).get(...p) as { n: number | null }).n ?? 0;
  return {
    users: one("SELECT COUNT(*) n FROM users"),
    users7: one("SELECT COUNT(*) n FROM users WHERE created_at >= ?", at - 7 * DAY),
    pro: one("SELECT COUNT(*) n FROM users WHERE pro_until > ?", at),
    revenue30: one("SELECT SUM(amount) n FROM payments WHERE status = 'success' AND updated_at >= ?", at - 30 * DAY),
    paid30: one("SELECT COUNT(*) n FROM payments WHERE status = 'success' AND updated_at >= ?", at - 30 * DAY),
    active: one("SELECT COUNT(*) n FROM listings WHERE gone_at IS NULL"),
    deals24: one("SELECT COUNT(*) n FROM listings WHERE flag = 'deal' AND posted_at >= ?", at - DAY),
    suspicious: one("SELECT COUNT(*) n FROM listings WHERE flag = 'suspicious' AND gone_at IS NULL"),
    lastListing: one("SELECT MAX(posted_at) n FROM listings"),
    notif24: one("SELECT COUNT(*) n FROM notifications WHERE delivered_at >= ?", at - DAY),
    wishes: one("SELECT COUNT(*) n FROM wishes"),
    push: one("SELECT COUNT(*) n FROM push_subscriptions"),
  };
}

export interface AdminUser {
  id: number;
  email: string;
  region: string;
  pro_until: number;
  created_at: number;
  wishes: number;
  paid: number;
}
export function users(q = "", limit = 50): AdminUser[] {
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  return db()
    .prepare(
      `SELECT u.id, u.email, u.region, u.pro_until, u.created_at,
         (SELECT COUNT(*) FROM wishes w WHERE w.user_id = u.id) wishes,
         (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.user_id = u.id AND p.status = 'success') paid
       FROM users u WHERE lower(u.email) LIKE ? ESCAPE '\\' ORDER BY u.created_at DESC LIMIT ?`
    )
    .all(like, limit) as AdminUser[];
}

export function payments(limit = 50) {
  return db()
    .prepare(
      `SELECT p.id, p.invoice_id, p.period, p.amount, p.status, p.provider, p.created_at, p.updated_at, u.email
       FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC LIMIT ?`
    )
    .all(limit) as { id: number; invoice_id: string; period: string; amount: number; status: string; provider: string; created_at: number; updated_at: number; email: string }[];
}

/** Оголошення для модерації: спершу підозрілі, потім найсвіжіші знахідки. */
export function listingsForReview(show: "suspicious" | "deals" | "hidden", limit = 50): Listing[] {
  const where =
    show === "hidden" ? "hidden_at IS NOT NULL" : show === "suspicious" ? "gone_at IS NULL AND flag = 'suspicious'" : "gone_at IS NULL AND flag = 'deal'";
  return db().prepare(`SELECT * FROM listings WHERE ${where} ORDER BY posted_at DESC LIMIT ?`).all(limit) as Listing[];
}

export function recentLog(limit = 30) {
  return db().prepare("SELECT * FROM admin_log ORDER BY created_at DESC, id DESC LIMIT ?").all(limit) as { id: number; admin_email: string; action: string; target: string; detail: string; created_at: number }[];
}

/** Видати Pro на N днів від сьогодні (або від поточного кінця, якщо Pro ще діє), або зняти (days = 0). */
export function setPro(admin: Pick<User, "email">, userId: number, days: number): { ok: boolean; pro_until?: number } {
  const u = db().prepare("SELECT id, email, pro_until FROM users WHERE id = ?").get(userId) as { id: number; email: string; pro_until: number } | undefined;
  if (!u) return { ok: false };
  const at = now();
  const until = days === 0 ? 0 : Math.max(u.pro_until, at) + days * DAY;
  db().transaction(() => {
    db().prepare("UPDATE users SET pro_until = ? WHERE id = ?").run(until, u.id);
    log(admin, days === 0 ? "pro_revoke" : "pro_grant", u.email, days ? `${days} дн.` : "");
  })();
  return { ok: true, pro_until: until };
}

/**
 * Зняти оголошення з публікації чи повернути. Ховаємо через gone_at (стрічка, сповіщення й ціни
 * вже його поважають) і позначаємо hidden_at, щоб відрізнити від проданих. source_id не чіпаємо:
 * воркер вставляє через INSERT OR IGNORE за (source, source_id), тож приховане не повернеться.
 */
export function setListingHidden(admin: Pick<User, "email">, id: number, hidden: boolean): boolean {
  const l = db().prepare("SELECT id, hidden_at FROM listings WHERE id = ?").get(id) as { id: number; hidden_at: number | null } | undefined;
  if (!l) return false;
  if (hidden === !!l.hidden_at) return true;
  const at = now();
  db().transaction(() => {
    if (hidden) db().prepare("UPDATE listings SET gone_at = ?, hidden_at = ? WHERE id = ?").run(at, at, id);
    else db().prepare("UPDATE listings SET gone_at = NULL, hidden_at = NULL WHERE id = ?").run(id);
    log(admin, hidden ? "listing_hide" : "listing_restore", `#${id}`);
  })();
  return true;
}
