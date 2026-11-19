import type { NextRequest } from "next/server";
import { z } from "zod";
import { demoAllowed, getPayment, settlePayment } from "@/lib/payments";
import { jsonError, jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  if (!demoAllowed()) return jsonError(404, "not_found", "Не знайдено.");
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, z.object({ invoice: z.string().regex(/^demo_[a-f0-9]{24}$/) }));
  if ("error" in body) return body.error;
  const p = getPayment(body.data.invoice);
  if (!p || p.user_id !== g.user!.id || p.provider !== "demo") return jsonError(404, "not_found", "Рахунок не знайдено.");
  const r = settlePayment(body.data.invoice, p.amount);
  if (!r.ok) return jsonError(409, "payment_error", "Не вдалося зарахувати оплату.");
  return jsonOk({ ok: true });
}
