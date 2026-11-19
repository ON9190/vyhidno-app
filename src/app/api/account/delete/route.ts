import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/auth";
import { jsonError, jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, z.object({ confirm: z.string().max(20) }));
  if ("error" in body) return body.error;
  if (body.data.confirm.trim().toUpperCase() !== "ВИДАЛИТИ") return jsonError(422, "validation", "Введіть слово ВИДАЛИТИ для підтвердження.");
  db().prepare("DELETE FROM users WHERE id = ?").run(g.user!.id); // каскадно видаляє сесії, бажання, сповіщення, підписки
  (await cookies()).delete(SESSION_COOKIE());
  return jsonOk({ ok: true });
}
