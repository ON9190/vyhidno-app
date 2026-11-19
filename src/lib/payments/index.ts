import crypto from "node:crypto";
import { db, now, DAY } from "../db";
import { PRICES, type Period } from "../plan";

/**
 * Платежі. Провайдер обирається змінною PAYMENTS_PROVIDER:
 *  - "monobank" — еквайринг Monobank (рахунок + вебхук з ECDSA-підписом);
 *  - "demo"     — тестова оплата без грошей (заборонена в production без DEMO_MODE=1).
 * Оплата разова за період (місяць/рік) і продовжує Pro — без автосписань.
 */
export interface Checkout {
  invoiceId: string;
  pageUrl: string;
}

export const provider = () => (process.env.PAYMENTS_PROVIDER || "demo") as "monobank" | "demo";

export function demoAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "1";
}

const MONO_API = "https://api.monobank.ua";

export async function createCheckout(userId: number, period: Period, origin: string): Promise<Checkout> {
  const amount = PRICES[period].amount;
  if (provider() === "monobank") {
    const token = process.env.MONOBANK_TOKEN;
    if (!token) throw new Error("MONOBANK_TOKEN не задано");
    const reference = crypto.randomUUID();
    const res = await fetch(`${MONO_API}/api/merchant/invoice/create`, {
      method: "POST",
      headers: { "X-Token": token, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: amount * 100,
        ccy: 980,
        merchantPaymInfo: { reference, destination: `Вигідно Pro — ${PRICES[period].label.toLowerCase()}` },
        redirectUrl: `${origin}/pro?paid=1`,
        webHookUrl: `${origin}/api/pay/webhook`,
        validity: 3600,
      }),
    });
    if (!res.ok) throw new Error(`Monobank: ${res.status}`);
    const data = (await res.json()) as { invoiceId: string; pageUrl: string };
    recordPayment(userId, "monobank", data.invoiceId, period, amount);
    return data;
  }
  if (!demoAllowed()) throw new Error("Демо-оплата вимкнена в production");
  const invoiceId = "demo_" + crypto.randomBytes(12).toString("hex");
  recordPayment(userId, "demo", invoiceId, period, amount);
  return { invoiceId, pageUrl: `/pro/oplata?invoice=${invoiceId}` };
}

function recordPayment(userId: number, prov: string, invoiceId: string, period: Period, amount: number) {
  db()
    .prepare("INSERT INTO payments (user_id, provider, invoice_id, period, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'created', ?, ?)")
    .run(userId, prov, invoiceId, period, amount, now(), now());
}

/**
 * Ідемпотентно зараховує оплату: статус змінюється з 'created' на 'success'
 * лише один раз, сума має збігатися з очікуваною.
 */
export function settlePayment(invoiceId: string, paidAmountUah: number): { ok: boolean; reason?: string } {
  const p = db().prepare("SELECT * FROM payments WHERE invoice_id = ?").get(invoiceId) as
    | { id: number; user_id: number; period: Period; amount: number; status: string }
    | undefined;
  if (!p) return { ok: false, reason: "unknown_invoice" };
  if (p.status === "success") return { ok: true, reason: "already" };
  if (paidAmountUah !== p.amount) return { ok: false, reason: "amount_mismatch" };
  const tx = db().transaction(() => {
    const upd = db().prepare("UPDATE payments SET status = 'success', updated_at = ? WHERE id = ? AND status != 'success'").run(now(), p.id);
    if (!upd.changes) return;
    const u = db().prepare("SELECT pro_until FROM users WHERE id = ?").get(p.user_id) as { pro_until: number };
    const from = Math.max(now(), u.pro_until);
    db().prepare("UPDATE users SET pro_until = ? WHERE id = ?").run(from + PRICES[p.period].days * DAY, p.user_id);
  });
  tx();
  return { ok: true };
}

export function markPaymentFailed(invoiceId: string, status: string) {
  db().prepare("UPDATE payments SET status = ?, updated_at = ? WHERE invoice_id = ? AND status = 'created'").run(status.slice(0, 20), now(), invoiceId);
}

export function getPayment(invoiceId: string) {
  return db().prepare("SELECT * FROM payments WHERE invoice_id = ?").get(invoiceId) as
    | { id: number; user_id: number; provider: string; period: Period; amount: number; status: string }
    | undefined;
}

// ── Monobank: перевірка підпису вебхука ──────────────────
let cachedPubKey: { pem: string; at: number } | null = null;

export async function monobankPublicKey(force = false): Promise<string> {
  if (!force && cachedPubKey && now() - cachedPubKey.at < DAY) return cachedPubKey.pem;
  const res = await fetch(`${MONO_API}/api/merchant/pubkey`, { headers: { "X-Token": process.env.MONOBANK_TOKEN || "" } });
  if (!res.ok) throw new Error("pubkey fetch failed");
  const { key } = (await res.json()) as { key: string };
  const pem = Buffer.from(key, "base64").toString("utf8");
  cachedPubKey = { pem, at: now() };
  return pem;
}

/** ECDSA SHA-256: підпис (base64 у заголовку X-Sign) над сирим тілом запиту. */
export function verifyMonobankSignature(rawBody: string, signatureB64: string, publicKeyPem: string): boolean {
  try {
    return crypto.verify("sha256", Buffer.from(rawBody), publicKeyPem, Buffer.from(signatureB64, "base64"));
  } catch {
    return false;
  }
}

/** Повторна перевірка статусу напряму в Monobank — не віримо лише вебхуку. */
export async function monobankInvoiceStatus(invoiceId: string): Promise<{ status: string; amount: number }> {
  const res = await fetch(`${MONO_API}/api/merchant/invoice/status?invoiceId=${encodeURIComponent(invoiceId)}`, {
    headers: { "X-Token": process.env.MONOBANK_TOKEN || "" },
  });
  if (!res.ok) throw new Error("status fetch failed");
  return (await res.json()) as { status: string; amount: number };
}
