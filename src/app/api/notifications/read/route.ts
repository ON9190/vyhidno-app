import type { NextRequest } from "next/server";
import { markAllRead } from "@/lib/notify";
import { jsonOk } from "@/lib/security";
import { guard } from "@/lib/route";

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  markAllRead(g.user!.id);
  return jsonOk({ ok: true });
}
