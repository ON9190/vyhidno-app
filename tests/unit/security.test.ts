import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, makeUser } from "./helpers";
import { rateLimit, resetRateLimits, safeNextPath, safeListingUrl, checkMutation, readJson } from "@/lib/security";
import { createSession, userBySessionToken, destroySession, verifyCredentials } from "@/lib/auth";
import { db } from "@/lib/db";
import { z } from "zod";

describe("безпека", () => {
  beforeEach(() => {
    freshDb();
    resetRateLimits();
  });

  it("ковзний ліміт запитів", () => {
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, 1000 + i).ok).toBe(true);
    expect(rateLimit("k", 3, 1000, 1500).ok).toBe(false);
    expect(rateLimit("k", 3, 1000, 2100).ok).toBe(true);
  });

  it("редирект лише на внутрішні шляхи", () => {
    expect(safeNextPath("/bazhannia")).toBe("/bazhannia");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("javascript:alert(1)")).toBe("/");
  });

  it("зовнішні посилання лише https на дозволені домени", () => {
    expect(safeListingUrl("https://www.olx.ua/d/obyavlenie/x")).toContain("olx.ua");
    expect(safeListingUrl("http://www.olx.ua/x")).toBeNull();
    expect(safeListingUrl("https://olx.ua.evil.com/x")).toBeNull();
    expect(safeListingUrl("javascript:alert(1)")).toBeNull();
  });

  it("CSRF: мутація без нашого Origin відхиляється", () => {
    const mk = (origin: string | null, ct = "application/json") =>
      new Request("http://localhost:3000/api/wishes", { method: "POST", headers: { ...(origin ? { origin } : {}), "content-type": ct, host: "localhost:3000" } });
    expect(checkMutation(mk("http://localhost:3000"))).toBeNull();
    expect(checkMutation(mk("https://evil.com"))?.status).toBe(403);
    expect(checkMutation(mk(null))?.status).toBe(403);
    expect(checkMutation(mk("http://localhost:3000", "application/x-www-form-urlencoded"))?.status).toBe(415);
  });

  it("обмежує розмір тіла запиту", async () => {
    const req = new Request("http://x", { method: "POST", body: "x".repeat(20_000) });
    const r = await readJson(req, z.object({}));
    expect("error" in r && r.error.status).toBe(413);
  });

  it("сесії: у БД лише хеш токена, термін дії, вихід", async () => {
    const u = await makeUser();
    const { token } = createSession(u.id);
    const stored = db().prepare("SELECT id_hash FROM sessions").get() as { id_hash: string };
    expect(stored.id_hash).not.toContain(token);
    expect(stored.id_hash).toHaveLength(64);
    expect(userBySessionToken(token)?.id).toBe(u.id);
    expect(userBySessionToken("wrong")).toBeNull();
    db().prepare("UPDATE sessions SET expires_at = 1").run();
    expect(userBySessionToken(token)).toBeNull();
    const s2 = createSession(u.id);
    destroySession(s2.token);
    expect(userBySessionToken(s2.token)).toBeNull();
  });

  it("паролі зберігаються як argon2id і перевіряються", async () => {
    const u = await makeUser("p@test.ua");
    const row = db().prepare("SELECT pw_hash FROM users WHERE id = ?").get(u.id) as { pw_hash: string };
    expect(row.pw_hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyCredentials("p@test.ua", "correct horse battery")).not.toBeNull();
    expect(await verifyCredentials("p@test.ua", "wrong password!")).toBeNull();
    expect(await verifyCredentials("nobody@test.ua", "correct horse battery")).toBeNull();
    expect(await verifyCredentials("P@TEST.UA", "correct horse battery")).not.toBeNull(); // email без урахування регістру
  });
});
