import type { NextRequest } from "next/server";
import { z } from "zod";
import { saveSubscription } from "@/lib/notify";
import { jsonOk, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

const b64url = z.string().min(10).max(200).regex(/^[A-Za-z0-9_-]+=*$/);
const schema = z.object({
  endpoint: z
    .string()
    .url()
    .max(1000)
    .refine((u) => u.startsWith("https://"), "Некоректна підписка."),
  keys: z.object({ p256dh: b64url, auth: z.string().min(8).max(100).regex(/^[A-Za-z0-9_-]+=*$/) }),
});

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.res) return g.res;
  const body = await readJson(req, schema);
  if ("error" in body) return body.error;
  saveSubscription(g.user!.id, { endpoint: body.data.endpoint, p256dh: body.data.keys.p256dh, auth: body.data.keys.auth });
  return jsonOk({ ok: true }, 201);
}
