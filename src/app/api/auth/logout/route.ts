import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { destroySession, SESSION_COOKIE } from "@/lib/auth";
import { checkMutation, jsonOk } from "@/lib/security";

export async function POST(req: NextRequest) {
  const bad = checkMutation(req);
  if (bad) return bad;
  const store = await cookies();
  destroySession(store.get(SESSION_COOKIE())?.value);
  store.delete(SESSION_COOKIE());
  return jsonOk({ ok: true });
}
