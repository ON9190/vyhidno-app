import { describe, it, expect, beforeEach } from "vitest";
import crypto from "node:crypto";
import { freshDb, makeUser } from "./helpers";
import { emailFromIdToken, buildAuthRequest, readAuthCookie, sameState, findOrCreateGoogleUser } from "@/lib/google";
import { verifyCredentials } from "@/lib/auth";

const CID = "client-123.apps.googleusercontent.com";
const tok = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const good = { iss: "https://accounts.google.com", aud: CID, exp: Math.floor(Date.now() / 1000) + 600, email: "Ann@Gmail.com", email_verified: true };

describe("вхід через Google", () => {
  beforeEach(() => {
    freshDb();
    process.env.GOOGLE_CLIENT_ID = CID;
    process.env.GOOGLE_CLIENT_SECRET = "secret";
  });

  it("приймає лише справжній, свіжий токен для нашого застосунку з підтвердженим email", () => {
    expect(emailFromIdToken(tok(good), CID)).toBe("ann@gmail.com");
    expect(emailFromIdToken(tok({ ...good, aud: "someone-else" }), CID)).toBeNull();
    expect(emailFromIdToken(tok({ ...good, iss: "https://evil.example" }), CID)).toBeNull();
    expect(emailFromIdToken(tok({ ...good, exp: Math.floor(Date.now() / 1000) - 10 }), CID)).toBeNull();
    expect(emailFromIdToken(tok({ ...good, email_verified: false }), CID)).toBeNull();
    expect(emailFromIdToken("сміття", CID)).toBeNull();
  });

  it("PKCE: challenge у посиланні відповідає verifier у cookie, state звіряється", () => {
    const { url, cookie } = buildAuthRequest("http://localhost/api/auth/google/callback", "/bazhannia");
    const u = new URL(url);
    const saved = readAuthCookie(cookie)!;
    expect(saved.next).toBe("/bazhannia");
    expect(u.searchParams.get("state")).toBe(saved.state);
    expect(u.searchParams.get("code_challenge")).toBe(crypto.createHash("sha256").update(saved.verifier).digest("base64url"));
    expect(u.searchParams.get("client_id")).toBe(CID);
    expect(sameState(saved.state, saved.state)).toBe(true);
    expect(sameState(saved.state, saved.state.slice(1) + "x")).toBe(false);
    expect(readAuthCookie("не-json")).toBeNull();
  });

  it("входить в наявний акаунт за email, інакше створює новий без пароля", async () => {
    const u = await makeUser("ann@gmail.com");
    expect(findOrCreateGoogleUser("ann@gmail.com").id).toBe(u.id);
    const fresh = findOrCreateGoogleUser("new@gmail.com");
    expect(fresh.email).toBe("new@gmail.com");
    expect(findOrCreateGoogleUser("new@gmail.com").id).toBe(fresh.id);
    expect(await verifyCredentials("new@gmail.com", "!google")).toBeNull();
  });
});
