import type { NextRequest } from "next/server";
import { buildSchema, buildsThisMonth, pickBuild, saveBuild, partLabel } from "@/lib/build";
import { isPro } from "@/lib/auth";
import { PLAN } from "@/lib/plan";
import { jsonError, jsonOk, readJson, rateLimit } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const user = g.user!;
  const body = await readJson(req, buildSchema);
  if ("error" in body) return body.error;
  const pro = isPro(user);
  const used = buildsThisMonth(user.id);
  if (!pro && used >= PLAN.free.buildsPerMonth)
    return jsonError(403, "limit", "Безкоштовний підбір цього місяця вже використано. У Pro — без обмежень.");
  if (!rateLimit(`build:${user.id}`, 20, 60_000).ok) return jsonError(429, "rate_limited", "Забагато запитів. Спробуйте за хвилину.");
  const result = pickBuild(body.data);
  if (result.status !== "impossible") saveBuild(user.id, body.data, result);
  const left = pro ? null : Math.max(0, PLAN.free.buildsPerMonth - used - (result.status !== "impossible" ? 1 : 0));
  return jsonOk({
    left,
    result: {
      ...result,
      parts: result.parts.map((p) => ({
        category: p.category,
        label: partLabel(p.category),
        model: { id: p.model.id, name: p.model.name },
        listing: { id: p.listing.id, price: p.listing.price, city: p.listing.city, condition: p.listing.condition },
      })),
    },
  });
}
