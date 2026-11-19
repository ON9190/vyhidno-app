import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { verifyCredentials, createSession, cookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).email("Перевірте email."),
  password: z.string().min(1, "Введіть пароль.").max(128),
});

export async function POST(req: NextRequest) {
  const g = await guard(req, { auth: false });
  if (g.res) return g.res;
  const body = await readJson(req, schema);
  if ("error" in body) return body.error;
  const { email, password } = body.data;
  // ліміт і на IP, і на акаунт — проти перебору паролів
  const a = rateLimit(`login-ip:${clientIp(req)}`, 20, 15 * 60_000);
  const b = rateLimit(`login-acc:${email}`, 8, 15 * 60_000);
  if (!a.ok || !b.ok) return jsonError(429, "rate_limited", "Забагато спроб входу. Спробуйте через 15 хвилин.", { retryAfter: Math.max(a.retryAfter, b.retryAfter) });
  const user = await verifyCredentials(email, password);
  if (!user) return jsonError(401, "bad_credentials", "Неправильний email або пароль.");
  const s = createSession(user.id);
  (await cookies()).set(SESSION_COOKIE(), s.token, cookieOptions(s.expires));
  return jsonOk({ ok: true });
}
