import type { NextRequest } from "next/server";
import { z } from "zod";
import { isAdmin, setListingHidden } from "@/lib/admin";
import { jsonError, jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

/** Зняти оголошення з публікації або повернути. Не адміну — 404. */
export async function POST(req: NextRequest) {
  const g = await guard(req, { limit: 120 });
  if (g.res) return g.res;
  if (!isAdmin(g.user)) return jsonError(404, "not_found", "Не знайдено.");
  const body = await readJson(req, z.object({ id: z.number().int().positive(), hidden: z.boolean() }));
  if ("error" in body) return body.error;
  if (!setListingHidden(g.user!, body.data.id, body.data.hidden)) return jsonError(404, "not_found", "Оголошення не знайдено.");
  return jsonOk({ ok: true });
}
