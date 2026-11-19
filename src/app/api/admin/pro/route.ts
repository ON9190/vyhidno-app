import type { NextRequest } from "next/server";
import { z } from "zod";
import { isAdmin, setPro } from "@/lib/admin";
import { jsonError, jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

/** Видати або зняти Pro. Не адміну — 404, щоб не розкривати, що такий маршрут існує. */
export async function POST(req: NextRequest) {
  const g = await guard(req, { limit: 60 });
  if (g.res) return g.res;
  if (!isAdmin(g.user)) return jsonError(404, "not_found", "Не знайдено.");
  const body = await readJson(req, z.object({ userId: z.number().int().positive(), days: z.union([z.literal(0), z.literal(7), z.literal(30), z.literal(365)]) }));
  if ("error" in body) return body.error;
  const r = setPro(g.user!, body.data.userId, body.data.days);
  if (!r.ok) return jsonError(404, "not_found", "Користувача не знайдено.");
  return jsonOk(r);
}
