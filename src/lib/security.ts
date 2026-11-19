import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

/** Ковзне вікно лімітів у пам'яті процесу (для кількох інстансів — винести в Redis). */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, at = Date.now()): { ok: boolean; retryAfter: number } {
  const arr = (buckets.get(key) ?? []).filter((t) => at - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return { ok: false, retryAfter: Math.ceil((windowMs - (at - arr[0])) / 1000) };
  }
  arr.push(at);
  buckets.set(key, arr);
  if (buckets.size > 50_000) {
    for (const [k, v] of buckets) if (!v.some((t) => at - t < windowMs)) buckets.delete(k);
  }
  return { ok: true, retryAfter: 0 };
}

export function resetRateLimits() {
  buckets.clear();
}

export function clientIp(req: NextRequest | Request): string {
  const h = req.headers;
  if (process.env.TRUST_PROXY === "1") {
    const fwd = h.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim().slice(0, 64);
    const real = h.get("x-real-ip");
    if (real) return real.trim().slice(0, 64);
  }
  return "local";
}

export function appOrigin(req: Request): string {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("host") ?? url.host;
  return `${url.protocol}//${host}`;
}

/**
 * CSRF-захист для мутацій: Origin обов'язковий і має збігатися з нашим,
 * тіло — тільки JSON (простий cross-site form-POST не пройде).
 */
export function checkMutation(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin || origin !== appOrigin(req)) {
    return jsonError(403, "forbidden_origin", "Запит відхилено.");
  }
  const ct = req.headers.get("content-type") ?? "";
  if (req.method !== "DELETE" && !ct.toLowerCase().startsWith("application/json")) {
    return jsonError(415, "unsupported_media_type", "Очікується JSON.");
  }
  return null;
}

export function jsonError(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Читає JSON із обмеженням розміру і валідує схемою zod. */
export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes = 16_384): Promise<{ data: T } | { error: NextResponse }> {
  const text = await req.text();
  if (text.length > maxBytes) return { error: jsonError(413, "too_large", "Запит завеликий.") };
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    return { error: jsonError(400, "bad_json", "Некоректний запит.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: jsonError(422, "validation", first?.message || "Перевірте поля форми.", { field: first?.path.join(".") }) };
  }
  return { data: parsed.data };
}

/** Дозволяємо зовнішні посилання лише на https і відомі домени джерел. */
const ALLOWED_LISTING_HOSTS = (process.env.LISTING_HOSTS || "www.olx.ua,olx.ua")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export function safeListingUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    if (url.protocol !== "https:") return null;
    if (!ALLOWED_LISTING_HOSTS.includes(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Внутрішній шлях для редиректів: лише відносні шляхи цього сайту. */
export function safeNextPath(p: string | null | undefined, fallback = "/"): string {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.startsWith("/\\")) return fallback;
  return p;
}
