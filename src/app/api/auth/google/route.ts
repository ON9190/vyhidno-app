import { NextResponse, type NextRequest } from "next/server";
import { googleEnabled, buildAuthRequest, OAUTH_COOKIE, oauthCookieOptions } from "@/lib/google";
import { appOrigin, clientIp, rateLimit, safeNextPath } from "@/lib/security";

/** Початок входу через Google: перенаправлення на сторінку вибору акаунта Google. */
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  if (!googleEnabled()) return NextResponse.redirect(`${origin}/vkhid`);
  if (!rateLimit(`google:${clientIp(req)}`, 30, 10 * 60_000).ok) return NextResponse.redirect(`${origin}/vkhid?err=rate`);
  const next = safeNextPath(req.nextUrl.searchParams.get("next"), "/znakhidky");
  const { url, cookie } = buildAuthRequest(`${origin}/api/auth/google/callback`, next);
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, cookie, oauthCookieOptions);
  return res;
}
