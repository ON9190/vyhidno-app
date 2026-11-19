import type { NextRequest } from "next/server";
import { addWish, wishSchema } from "@/lib/wishes";
import { jsonError, jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";
import { getModel } from "@/lib/catalog";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, wishSchema);
  if ("error" in body) return body.error;
  const r = addWish(g.user!, body.data);
  if (!r.ok && r.code === "limit") return jsonError(403, "limit", "Досягнуто ліміту бажань безкоштовного плану. Перейдіть на Pro, щоб додати більше.");
  if (!r.ok) return jsonError(409, "duplicate", `Ви вже стежите за ${getModel(body.data.modelId)?.name} з такими умовами.`);
  return jsonOk({ wish: r.wish }, 201);
}
