import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { REGION_IDS } from "@/lib/catalog";
import { jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, z.object({ region: z.string().refine((v) => v === "all" || REGION_IDS.has(v), "Невідомий регіон.") }));
  if ("error" in body) return body.error;
  db().prepare("UPDATE users SET region = ? WHERE id = ?").run(body.data.region, g.user!.id);
  return jsonOk({ ok: true });
}
