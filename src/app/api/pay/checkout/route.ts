import type { NextRequest } from "next/server";
import { z } from "zod";
import { createCheckout } from "@/lib/payments";
import { appOrigin, jsonError, jsonOk, readJson, rateLimit } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, z.object({ period: z.enum(["month", "year"]) }));
  if ("error" in body) return body.error;
  if (!rateLimit(`checkout:${g.user!.id}`, 10, 10 * 60_000).ok) return jsonError(429, "rate_limited", "Забагато спроб оплати. Спробуйте пізніше.");
  try {
    const c = await createCheckout(g.user!.id, body.data.period, appOrigin(req));
    return jsonOk({ pageUrl: c.pageUrl });
  } catch (e) {
    console.error("checkout:", e instanceof Error ? e.message : e);
    return jsonError(502, "payment_unavailable", "Оплата тимчасово недоступна. Спробуйте за кілька хвилин.");
  }
}
