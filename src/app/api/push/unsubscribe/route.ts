import type { NextRequest } from "next/server";
import { z } from "zod";
import { removeSubscription } from "@/lib/notify";
import { jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, z.object({ endpoint: z.string().max(1000) }));
  if ("error" in body) return body.error;
  removeSubscription(g.user!.id, body.data.endpoint);
  return jsonOk({ ok: true });
}
