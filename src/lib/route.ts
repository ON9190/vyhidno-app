import type { NextRequest } from "next/server";
import { currentUser, type User } from "./auth";
import { checkMutation, clientIp, jsonError, rateLimit } from "./security";

/** Обгортка для мутацій: CSRF (Origin), загальний ліміт запитів, обов'язкова сесія. */
export async function guard(req: NextRequest, opts: { auth?: boolean; limit?: number } = {}): Promise<{ user: User | null; res?: Response }> {
  const bad = checkMutation(req);
  if (bad) return { user: null, res: bad };
  const rl = rateLimit(`api:${clientIp(req)}`, opts.limit ?? 120, 60_000);
  if (!rl.ok) return { user: null, res: jsonError(429, "rate_limited", "Забагато запитів. Спробуйте за хвилину.", { retryAfter: rl.retryAfter }) };
  const user = await currentUser();
  if (opts.auth !== false && !user) return { user: null, res: jsonError(401, "unauthorized", "Увійдіть в акаунт.") };
  return { user };
}
