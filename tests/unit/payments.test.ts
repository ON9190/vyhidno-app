import { describe, it, expect, beforeEach } from "vitest";
import crypto from "node:crypto";
import { freshDb, makeUser } from "./helpers";
import { createCheckout, settlePayment, verifyMonobankSignature, getPayment } from "@/lib/payments";
import { getUserById, isPro } from "@/lib/auth";
import { DAY } from "@/lib/db";

describe("оплати", () => {
  beforeEach(() => {
    freshDb();
    process.env.PAYMENTS_PROVIDER = "demo";
  });

  it("зараховує оплату один раз і продовжує Pro", async () => {
    const u = await makeUser();
    const c = await createCheckout(u.id, "month", "http://localhost");
    expect(c.pageUrl).toMatch(/^\/pro\/oplata\?invoice=demo_/);
    expect(settlePayment(c.invoiceId, 79).ok).toBe(true);
    const after1 = getUserById(u.id)!.pro_until;
    expect(isPro(getUserById(u.id))).toBe(true);
    expect(after1 - Date.now()).toBeGreaterThan(30 * DAY);
    expect(settlePayment(c.invoiceId, 79)).toEqual({ ok: true, reason: "already" });
    expect(getUserById(u.id)!.pro_until).toBe(after1); // повтор не продовжує вдруге
  });

  it("відхиляє неправильну суму і невідомий рахунок", async () => {
    const u = await makeUser();
    const c = await createCheckout(u.id, "year", "http://localhost");
    expect(settlePayment(c.invoiceId, 1)).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(settlePayment("nope", 690)).toEqual({ ok: false, reason: "unknown_invoice" });
    expect(getPayment(c.invoiceId)!.status).toBe("created");
    expect(isPro(getUserById(u.id))).toBe(false);
  });

  it("продовження додається до поточного терміну", async () => {
    const u = await makeUser();
    const a = await createCheckout(u.id, "month", "http://x");
    settlePayment(a.invoiceId, 79);
    const first = getUserById(u.id)!.pro_until;
    const b = await createCheckout(u.id, "month", "http://x");
    settlePayment(b.invoiceId, 79);
    expect(getUserById(u.id)!.pro_until - first).toBeGreaterThanOrEqual(30 * DAY);
  });

  it("перевіряє ECDSA-підпис вебхука Monobank", () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const body = JSON.stringify({ invoiceId: "abc", status: "success" });
    const sig = crypto.sign("sha256", Buffer.from(body), privateKey).toString("base64");
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(verifyMonobankSignature(body, sig, pem)).toBe(true);
    expect(verifyMonobankSignature(body.replace("success", "failure"), sig, pem)).toBe(false);
    expect(verifyMonobankSignature(body, "garbage", pem)).toBe(false);
  });
});
