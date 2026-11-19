import { hash, verify } from "@node-rs/argon2";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, now, DAY } from "./db";

export const SESSION_TTL = 30 * DAY;
export const isProd = () => process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1";
export const SESSION_COOKIE = () => (isProd() ? "__Host-vyhidno" : "vyhidno_session");

// OWASP: argon2id, m=19 MiB, t=2, p=1
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export interface User {
  id: number;
  email: string;
  region: string;
  pro_until: number;
  created_at: number;
}

export const isPro = (u: Pick<User, "pro_until"> | null | undefined, at = now()) => !!u && u.pro_until > at;

export function hashPassword(pw: string) {
  return hash(pw, ARGON);
}

// Хеш-приманка: якщо користувача немає, все одно рахуємо argon2 — однаковий час відповіді.
let dummyHash: Promise<string> | null = null;
const getDummy = () => (dummyHash ??= hash("timing-equalizer-" + crypto.randomBytes(8).toString("hex"), ARGON));

export async function verifyCredentials(email: string, pw: string): Promise<User | null> {
  const row = db().prepare("SELECT * FROM users WHERE email = ?").get(email) as (User & { pw_hash: string }) | undefined;
  if (!row) {
    await verify(await getDummy(), pw).catch(() => false);
    return null;
  }
  const ok = await verify(row.pw_hash, pw).catch(() => false);
  if (!ok) return null;
  const { pw_hash: _ignored, ...user } = row;
  return user;
}

export async function createUser(email: string, pw: string, region = "all"): Promise<User | null> {
  const pwHash = await hashPassword(pw);
  try {
    const info = db()
      .prepare("INSERT INTO users (email, pw_hash, region, created_at) VALUES (?, ?, ?, ?)")
      .run(email, pwHash, region, now());
    return getUserById(Number(info.lastInsertRowid));
  } catch (e: unknown) {
    if (e instanceof Error && /UNIQUE/.test(e.message)) return null;
    throw e;
  }
}

export function getUserById(id: number): User | null {
  return (db().prepare("SELECT id, email, region, pro_until, created_at FROM users WHERE id = ?").get(id) as User) ?? null;
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Токен сесії зберігається лише як SHA-256: витік БД не дає вкрасти сесії. */
export function createSession(userId: number): { token: string; expires: number } {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = now() + SESSION_TTL;
  db().prepare("INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(sha256(token), userId, now(), expires);
  return { token, expires };
}

export function userBySessionToken(token: string | undefined | null): User | null {
  if (!token || token.length > 128) return null;
  const row = db()
    .prepare(
      `SELECT u.id, u.email, u.region, u.pro_until, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?`
    )
    .get(sha256(token)) as (User & { expires_at: number }) | undefined;
  if (!row) return null;
  if (row.expires_at < now()) {
    db().prepare("DELETE FROM sessions WHERE id_hash = ?").run(sha256(token));
    return null;
  }
  const { expires_at: _e, ...user } = row;
  return user;
}

export function destroySession(token: string | undefined | null) {
  if (token) db().prepare("DELETE FROM sessions WHERE id_hash = ?").run(sha256(token));
}

export function destroyAllSessions(userId: number) {
  db().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

export const cookieOptions = (expires: number) => ({
  httpOnly: true,
  secure: isProd(),
  sameSite: "lax" as const,
  path: "/",
  expires: new Date(expires),
});

/** Поточний користувач у серверних компонентах і route handlers. */
export async function currentUser(): Promise<User | null> {
  const store = await cookies();
  return userBySessionToken(store.get(SESSION_COOKIE())?.value);
}
