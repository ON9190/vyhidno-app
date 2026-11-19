import { NextResponse, type NextRequest } from "next/server";
import { createSession, cookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { googleEnabled, readAuthCookie, sameState, exchangeCode, findOrCreateGoogleUser, OAUTH_COOKIE, oauthCookieOptions } from "@/lib/google";
import { appOrigin, safeNextPath } from "@/lib/security";

/** Повернення від Google: перевіряємо state і PKCE, отримуємо підтверджений email, входимо. */
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const fail = (code: string) => {
    const res = NextResponse.redirect(`${origin}/vkhid?err=${code}`);
    res.cookies.set(OAUTH_COOKIE, "", { ...oauthCookieOptions, maxAge: 0 });
    return res;
  };
  if (!googleEnabled()) return fail("google_off");
  const p = req.nextUrl.searchParams;
  const saved = readAuthCookie(req.cookies.get(OAUTH_COOKIE)?.value);
  const state = p.get("state") ?? "";
  const code = p.get("code");
  if (p.get("error")) return fail("google_cancel");
  if (!saved || !code || !sameState(state, saved.state)) return fail("google_state");

  const email = await exchangeCode(code, saved.verifier, `${origin}/api/auth/google/callback`).catch(() => null);
  if (!email) return fail("google_failed");

  const user = findOrCreateGoogleUser(email);
  const s = createSession(user.id);
  const res = NextResponse.redirect(`${origin}${safeNextPath(saved.next, "/znakhidky")}`);
  res.cookies.set(SESSION_COOKIE(), s.token, cookieOptions(s.expires));
  res.cookies.set(OAUTH_COOKIE, "", { ...oauthCookieOptions, maxAge: 0 });
  return res;
}
