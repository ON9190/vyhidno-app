import type { NextRequest } from "next/server";
import { markPaymentFailed, monobankInvoiceStatus, monobankPublicKey, provider, settlePayment, verifyMonobankSignature, getPayment } from "@/lib/payments";
import { jsonError, jsonOk } from "@/lib/security";

/**
 * Вебхук Monobank. Origin тут не перевіряємо (запит приходить від банку) —
 * натомість перевіряємо ECDSA-підпис і повторно запитуємо статус у банку.
 */
export async function POST(req: NextRequest) {
  if (provider() !== "monobank") return jsonError(404, "not_found", "Не знайдено.");
  const raw = await req.text();
  if (raw.length > 32_768) return jsonError(413, "too_large", "Завеликий запит.");
  const sign = req.headers.get("x-sign") || "";
  let valid = verifyMonobankSignature(raw, sign, await monobankPublicKey());
  if (!valid) valid = verifyMonobankSignature(raw, sign, await monobankPublicKey(true)); // ключ міг змінитися
  if (!valid) return jsonError(400, "bad_signature", "Некоректний підпис.");
  let data: { invoiceId?: string; status?: string };
  try {
    data = JSON.parse(raw);
  } catch {
    return jsonError(400, "bad_json", "Некоректний запит.");
  }
  if (!data.invoiceId || !getPayment(data.invoiceId)) return jsonOk({ ok: true }); // не наш рахунок — ігноруємо
  const fresh = await monobankInvoiceStatus(data.invoiceId);
  if (fresh.status === "success") settlePayment(data.invoiceId, Math.round(fresh.amount / 100));
  else if (["failure", "expired", "reversed"].includes(fresh.status)) markPaymentFailed(data.invoiceId, fresh.status);
  return jsonOk({ ok: true });
}
