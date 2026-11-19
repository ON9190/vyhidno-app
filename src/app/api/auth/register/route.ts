import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { createUser, createSession, cookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { REGION_IDS } from "@/lib/catalog";
import { clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/security";
import { guard } from "@/lib/route";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254, "Email задовгий.").email("Перевірте email."),
  password: z.string().min(10, "Пароль — щонайменше 10 символів.").max(128, "Пароль задовгий."),
  region: z.string().optional().transform((v) => (v && REGION_IDS.has(v) ? v : "all")),
  accept: z.literal(true, { message: "Потрібна згода з умовами." }),
});

const COMMON = new Set(["1234567890", "qwertyuiop", "password12", "1111111111", "0123456789", "qwerty1234", "йцукенгшщз"]);

export async function POST(req: NextRequest) {
  const g = await guard(req, { auth: false });
  if (g.res) return g.res;
  const rl = rateLimit(`register:${clientIp(req)}`, Number(process.env.REGISTER_LIMIT_PER_HOUR) || 5, 60 * 60_000);
  if (!rl.ok) return jsonError(429, "rate_limited", "Забагато спроб реєстрації. Спробуйте пізніше.", { retryAfter: rl.retryAfter });
  const body = await readJson(req, schema);
  if ("error" in body) return body.error;
  const { email, password, region } = body.data;
  if (COMMON.has(password.toLowerCase()) || password.toLowerCase().includes(email.split("@")[0]) && email.split("@")[0].length >= 4)
    return jsonError(422, "validation", "Цей пароль легко вгадати. Оберіть інший.", { field: "password" });
  const user = await createUser(email, password, region);
  if (!user) return jsonError(409, "email_taken", "Акаунт із цим email уже існує. Спробуйте увійти.", { field: "email" });
  const s = createSession(user.id);
  (await cookies()).set(SESSION_COOKIE(), s.token, cookieOptions(s.expires));
  return jsonOk({ ok: true }, 201);
}
