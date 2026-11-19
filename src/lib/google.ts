import crypto from "node:crypto";
import { db, now } from "./db";
import { getUserById, isProd, type User } from "./auth";

/**
 * Вхід через Google: OAuth 2.0 «authorization code» + PKCE, без сторонніх бібліотек.
 * Увімкнено, лише коли задано GOOGLE_CLIENT_ID і GOOGLE_CLIENT_SECRET.
 */
export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const OAUTH_COOKIE = "vyhidno_goauth";
export const oauthCookieOptions = { httpOnly: true, secure: isProd(), sameSite: "lax" as const, path: "/api/auth/google", maxAge: 600 };

const b64url = (b: Buffer) => b.toString("base64url");

/** Посилання на сторінку Google і те, що треба зберегти в cookie до повернення. */
export function buildAuthRequest(redirectUri: string, next: string) {
  const state = b64url(crypto.randomBytes(24));
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: b64url(Buffer.from(JSON.stringify({ state, verifier, next }))) };
}

export function readAuthCookie(raw: string | undefined): { state: string; verifier: string; next: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    return typeof v.state === "string" && typeof v.verifier === "string" && typeof v.next === "string" ? v : null;
  } catch {
    return null;
  }
}

export const sameState = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Перевіряє id_token, отриманий напряму від Google по TLS в обміні коду (тому підпис можна
 * не перевіряти — так дозволяє OpenID Connect), але обов'язково видавця, адресата, термін і підтверджений email.
 */
export function emailFromIdToken(idToken: string, clientId: string, at = Date.now()): string | null {
  const part = idToken.split(".")[1];
  if (!part) return null;
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") return null;
  if (c.aud !== clientId) return null;
  if (typeof c.exp !== "number" || c.exp * 1000 < at) return null;
  if (c.email_verified !== true || typeof c.email !== "string") return null;
  return c.email.trim().toLowerCase();
}

export async function exchangeCode(code: string, verifier: string, redirectUri: string): Promise<string | null> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { id_token?: string };
  return data.id_token ? emailFromIdToken(data.id_token, process.env.GOOGLE_CLIENT_ID!) : null;
}

/**
 * Знаходить акаунт за email (Google підтвердив, що адреса належить людині) або створює новий.
 * У нового акаунта пароля немає: «!google» не є хешем argon2, тож вхід паролем неможливий.
 */
export function findOrCreateGoogleUser(email: string): User {
  const existing = db().prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: number } | undefined;
  if (existing) return getUserById(existing.id)!;
  const info = db().prepare("INSERT INTO users (email, pw_hash, region, created_at) VALUES (?, '!google', 'all', ?)").run(email, now());
  return getUserById(Number(info.lastInsertRowid))!;
}
