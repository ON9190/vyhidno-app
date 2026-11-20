import { describe, it, expect } from "vitest";
import { extractPrice, guessCondition } from "../../lab/prices";
import { parseRobots, robotsAllows } from "../../lab/robots";
import { hostDecision, type AllowEntry } from "../../lab/policy";
import { createHttp, USER_AGENT } from "../../lab/http";
import { parseFeed } from "../../lab/connectors/rss";
import { productsFromJsonLd } from "../../lab/connectors/web";
import { manual } from "../../lab/connectors/manual";
import { rss } from "../../lab/connectors/rss";
import { web } from "../../lab/connectors/web";
import { ebay } from "../../lab/connectors/ebay";
import { telegram } from "../../lab/connectors/telegram";
import { openLabDb, report, saveListings } from "../../lab/store";
import type { Http, RunContext } from "../../lab/types";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const today = new Date().toISOString().slice(0, 10);
const entry = (host: string, extra: Partial<AllowEntry> = {}): AllowEntry => ({
  host,
  tosUrl: `https://${host}/terms`,
  tosCheckedAt: today,
  automatedAccessAllowed: true,
  quote: "Автоматичний доступ дозволено для некомерційного перегляду",
  ...extra,
});

const res = (body: string, status = 200, headers: Record<string, string> = {}) => new Response(body, { status, headers });
const mem = () => {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v) };
};
const ctxOf = (http: Http, args: Record<string, string> = {}, env: Record<string, string> = {}): RunContext => ({ http, env, args, now: Date.now(), log: () => {}, state: mem() });

describe("lab: ціни й стан", () => {
  it("витягує ціну з валютою з різних записів, без валюти ціни немає", () => {
    expect(extractPrice("RTX 3060 12 ГБ, 8 500 грн")).toEqual({ price: 8500, currency: "UAH" });
    expect(extractPrice("ртх 3060 ti 8gb, 9800 ₴")).toEqual({ price: 9800, currency: "UAH" });
    expect(extractPrice("RX 6600 8GB used, $140")).toEqual({ price: 140, currency: "USD" });
    expect(extractPrice("RX 6600 $140")).toEqual({ price: 140, currency: "USD" }); // число перед $ — це модель, а не ціна
    expect(extractPrice("Ryzen 5 5600 €95")).toEqual({ price: 95, currency: "EUR" });
    expect(extractPrice("3500$")).toEqual({ price: 3500, currency: "USD" });
    expect(extractPrice("Price 120.50 EUR")).toEqual({ price: 120.5, currency: "EUR" });
    expect(extractPrice("cena 1.500 zł")).toEqual({ price: 1500, currency: "PLN" });
    expect(extractPrice("RTX 3060 12 GB, торг")).toBeNull();
    expect(extractPrice("Куплю ріпак, ціна договірна")).toBeNull();
  });

  it("визначає стан за словами, «як нова» — це б/у", () => {
    expect(guessCondition("Ryzen 5 5600 новий, запечатаний")).toBe("new");
    expect(guessCondition("RX 6600 used")).toBe("used");
    expect(guessCondition("SSD як нова, 1750 грн")).toBe("used");
    expect(guessCondition("Блок живлення 650W")).toBe("unknown");
  });
});

describe("lab: robots.txt", () => {
  const txt = "User-agent: *\nDisallow: /search/\nDisallow: /private\nAllow: /private/open\nDisallow: /*.json$\n\nUser-agent: VyhidnoLab\nDisallow: /nolab";
  it("використовує групу для нашого агента, інакше *", () => {
    const mine = parseRobots(txt, USER_AGENT);
    expect(robotsAllows(mine, "/nolab/x")).toBe(false);
    expect(robotsAllows(mine, "/search/x")).toBe(true); // для нашого агента діє лише його група
    const star = parseRobots(txt, "SomeBot/1.0");
    expect(robotsAllows(star, "/search/?q=1")).toBe(false);
    expect(robotsAllows(star, "/private/secret")).toBe(false);
    expect(robotsAllows(star, "/private/open/page")).toBe(true); // довше правило Allow перемагає
    expect(robotsAllows(star, "/data.json")).toBe(false);
    expect(robotsAllows(star, "/data.json5")).toBe(true);
    expect(robotsAllows(star, "/d/listing/1")).toBe(true);
  });
});

describe("lab: політика допуску", () => {
  it("Facebook/Instagram заборонено завжди, навіть із записом", () => {
    expect(hostDecision("www.facebook.com", "web", [entry("facebook.com")]).ok).toBe(false);
    expect(hostDecision("m.instagram.com", "web", [entry("instagram.com", { permission: "лист" })]).ok).toBe(false);
  });

  it("невідомий сайт без запису не пускає; із повним записом пускає", () => {
    expect(hostDecision("shop.example", "web", []).ok).toBe(false);
    expect(hostDecision("shop.example", "web", [entry("shop.example")]).ok).toBe(true);
    expect(hostDecision("www.shop.example", "web", [entry("shop.example")]).ok).toBe(true); // піддомен
  });

  it("неповний, застарілий чи негативний запис не діє", () => {
    const bad = (e: Partial<AllowEntry>) => hostDecision("shop.example", "web", [entry("shop.example", e)]).ok;
    expect(bad({ automatedAccessAllowed: false })).toBe(false);
    expect(bad({ quote: "" })).toBe(false);
    expect(bad({ tosUrl: "http://x" })).toBe(false);
    expect(bad({ tosCheckedAt: "не дата" })).toBe(false);
    expect(bad({ tosCheckedAt: "2025-01-01" })).toBe(false); // старше 180 днів
  });

  it("OLX потребує поля permission", () => {
    expect(hostDecision("www.olx.ua", "web", [entry("olx.ua")]).ok).toBe(false);
    expect(hostDecision("www.olx.ua", "web", [entry("olx.ua", { permission: "лист OLX від 2026-12-01, партнерський доступ" })]).ok).toBe(true);
  });

  it("API-режим: лише офіційні хости", () => {
    expect(hostDecision("api.ebay.com", "api", []).ok).toBe(true);
    expect(hostDecision("api.telegram.org", "api", []).ok).toBe(true);
    expect(hostDecision("api.evil.example", "api", []).ok).toBe(false);
  });
});

describe("lab: ввічливий клієнт", () => {
  it("відправляє чесний User-Agent без cookie й перевіряє robots.txt", async () => {
    const seen: { url: string; ua: string | null; cookie: string | null }[] = [];
    const f = (async (u: RequestInfo | URL, init?: RequestInit) => {
      const h = new Headers(init?.headers);
      seen.push({ url: String(u), ua: h.get("user-agent"), cookie: h.get("cookie") });
      return String(u).endsWith("/robots.txt") ? res("User-agent: *\nDisallow: /closed") : res("ok");
    }) as typeof fetch;
    const http = createHttp({ allow: [entry("shop.example")], fetchImpl: f, delayMs: 0 });
    expect((await http.get("https://shop.example/open", { mode: "web" })).text).toBe("ok");
    await expect(http.get("https://shop.example/closed/x", { mode: "web" })).rejects.toThrow(/robots/);
    expect(seen.every((s) => s.ua === USER_AGENT && !s.cookie)).toBe(true);
  });

  it("5xx на robots.txt означає «все заборонено»", async () => {
    const f = (async (u: RequestInfo | URL) => (String(u).endsWith("/robots.txt") ? res("", 503) : res("ok"))) as typeof fetch;
    const http = createHttp({ allow: [entry("shop.example")], fetchImpl: f, delayMs: 0 });
    await expect(http.get("https://shop.example/", { mode: "web" })).rejects.toThrow(/robots/);
  });

  it("не йде за перенаправленням на заборонений хост і не приймає URL з паролем", async () => {
    const f = (async (u: RequestInfo | URL) =>
      String(u).endsWith("/robots.txt") ? res("") : res("", 302, { location: "https://www.facebook.com/marketplace" })) as typeof fetch;
    const http = createHttp({ allow: [entry("shop.example"), entry("facebook.com")], fetchImpl: f, delayMs: 0 });
    await expect(http.get("https://shop.example/a", { mode: "web" })).rejects.toThrow(/Meta/);
    await expect(http.get("https://user:pw@shop.example/", { mode: "web" })).rejects.toThrow(/облікови/);
    await expect(http.get("https://evil.example/", { mode: "api" })).rejects.toThrow();
  });
});

describe("lab: конектори на імітованих відповідях", () => {
  it("manual: текст і JSON, без ціни відкидає", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lab-"));
    const txt = path.join(dir, "a.txt");
    fs.writeFileSync(txt, "# коментар\nRTX 3060 12 GB, 8 500 грн\nнічого не продаю\nRyzen 5 5600 новий, 3 650 грн\n");
    const rows = await manual.run(ctxOf({} as Http, { file: txt }));
    expect(rows.map((r) => [r.modelId, r.price, r.currency, r.condition])).toEqual([
      ["rtx-3060", 8500, "UAH", "unknown"],
      ["ryzen-5-5600", 3650, "UAH", "new"],
    ]);
    const js = path.join(dir, "a.json");
    fs.writeFileSync(js, JSON.stringify([{ title: "RX 6600 8GB", price: 140, currency: "usd", condition: "used", shipsToUA: true }, { title: "без ціни" }]));
    const j = await manual.run(ctxOf({} as Http, { file: js }));
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({ modelId: "rx-6600", currency: "USD", condition: "used", shipsToUA: true });
  });

  it("rss: RSS і Atom, ціна з назви або опису; опис не зберігається", async () => {
    const xml = `<rss><channel>
      <item><title>RTX 3060 12GB &amp; коробка, 8 500 грн</title><link>https://shop.example/1</link><guid>g1</guid><pubDate>Fri, 20 Nov 2026 10:00:00 GMT</pubDate></item>
      <item><title><![CDATA[Ryzen 5 5600]]></title><description><![CDATA[<p>Новий, <b>3 650 грн</b></p>]]></description><link>https://shop.example/2</link></item>
      <item><title>Без ціни</title><link>https://shop.example/3</link></item>
    </channel></rss>`;
    expect(parseFeed(xml)).toHaveLength(3);
    const atom = `<feed><entry><title>RX 6600 $140</title><link href="https://shop.example/4"/><id>urn:4</id><updated>2026-11-20T10:00:00Z</updated></entry></feed>`;
    const f = (async (u: RequestInfo | URL) => (String(u).endsWith("/robots.txt") ? res("") : res(String(u).includes("atom") ? atom : xml))) as typeof fetch;
    const http = createHttp({ allow: [entry("shop.example")], fetchImpl: f, delayMs: 0 });
    const rows = await rss.run(ctxOf(http, { feed: "https://shop.example/feed.xml" }));
    expect(rows.map((r) => [r.modelId, r.price])).toEqual([["rtx-3060", 8500], ["ryzen-5-5600", 3650]]);
    expect(rows[0].title).toBe("RTX 3060 12GB & коробка, 8 500 грн");
    expect(rows[0].postedAt).toBe(Date.parse("2026-11-20T10:00:00Z"));
    const a = await rss.run(ctxOf(http, { feed: "https://shop.example/atom.xml" }));
    expect(a[0]).toMatchObject({ modelId: "rx-6600", price: 140, currency: "USD", sourceId: "urn:4" });
    // без запису в allowlist стрічку не читаємо
    const closed = createHttp({ allow: [], fetchImpl: f, delayMs: 0 });
    await expect(rss.run(ctxOf(closed, { feed: "https://shop.example/feed.xml" }))).rejects.toThrow(/allowlist/);
  });

  it("web: JSON-LD (Product, @graph, ItemList), robots і заборонені сайти пропускаються", async () => {
    const page = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
      {"@type":"Product","name":"RTX 4060 8GB Palit","url":"/p/1","offers":{"@type":"Offer","price":"11000","priceCurrency":"UAH","itemCondition":"https://schema.org/UsedCondition"}},
      {"@type":"ItemList","itemListElement":[{"@type":"ListItem","item":{"@type":"Product","name":"Ryzen 5 5600","offers":[{"price":3900,"priceCurrency":"UAH"},{"price":3650,"priceCurrency":"UAH"}]}}]}
    ]}</script><script type="application/ld+json">{broken</script></html>`;
    expect(productsFromJsonLd(page)).toHaveLength(2);
    const f = (async (u: RequestInfo | URL) => {
      const s = String(u);
      if (s.endsWith("/robots.txt")) return res("User-agent: *\nDisallow: /secret");
      return res(page);
    }) as typeof fetch;
    const http = createHttp({ allow: [entry("shop.example")], fetchImpl: f, delayMs: 0 });
    const rows = await web.run(ctxOf(http, { urls: "https://shop.example/list,https://shop.example/secret/x,https://www.facebook.com/marketplace" }));
    expect(rows.map((r) => [r.modelId, r.price, r.condition])).toEqual([["rtx-4060", 11000, "used"], ["ryzen-5-5600", 3650, "unknown"]]);
    expect(rows[0].url).toBe("https://shop.example/p/1");
  });

  it("ebay: токен, запит із доставкою в Україну, розбір лотів", async () => {
    const calls: { url: string; auth: string | null; body?: string }[] = [];
    const http: Http = {
      post: async (url, body, o) => (calls.push({ url, auth: o.headers?.Authorization ?? null, body }), { status: 200, text: JSON.stringify({ access_token: "T" }) }),
      get: async (url, o) => {
        calls.push({ url, auth: o.headers?.Authorization ?? null });
        return {
          status: 200,
          text: JSON.stringify({
            itemSummaries: [
              { itemId: "v1|1|0", title: "NVIDIA GeForce RTX 3060 12GB GDDR6", price: { value: "180.00", currency: "USD" }, condition: "Used", itemWebUrl: "https://www.ebay.com/itm/1", itemLocation: { country: "DE" }, itemCreationDate: "2026-11-19T10:00:00Z" },
              { title: "без id", price: { value: "1", currency: "USD" } },
            ],
          }),
        };
      },
    };
    const rows = await ebay.run(ctxOf(http, { q: "RTX 3060", condition: "used" }, { EBAY_CLIENT_ID: "id", EBAY_CLIENT_SECRET: "secret" }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "ebay", modelId: "rtx-3060", price: 180, currency: "USD", condition: "used", shipsToUA: true, location: "DE" });
    expect(calls[0].auth).toBe(`Basic ${Buffer.from("id:secret").toString("base64")}`);
    expect(decodeURIComponent(calls[1].url)).toContain("deliveryCountry:UA,conditions:{USED}");
    expect(calls[1].auth).toBe("Bearer T");
  });

  it("telegram: лише channel_post, ціна обов'язкова, offset запам'ятовується, токен не потрапляє в дані", async () => {
    const http: Http = {
      post: async () => ({ status: 200, text: "{}" }),
      get: async () => ({
        status: 200,
        text: JSON.stringify({
          ok: true,
          result: [
            { update_id: 10, channel_post: { message_id: 5, date: 1_795_000_000, text: "RTX 3060 12 GB б/у\nТорг, Київ, 8 500 грн", chat: { id: -100, username: "barakholka_test" } } },
            { update_id: 11, channel_post: { message_id: 6, date: 1_795_000_100, text: "Привіт усім, продаж у коментарях", chat: { id: -100 } } },
            { update_id: 12, message: { message_id: 7, date: 1_795_000_200, text: "Ryzen 5 5600, 3650 грн", chat: { id: 77 } } },
          ],
        }),
      }),
    };
    const ctx = ctxOf(http, {}, { TELEGRAM_BOT_TOKEN: "123:SECRET" });
    const rows = await telegram.run(ctx);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "telegram:barakholka_test", sourceId: "-100:5", modelId: "rtx-3060", price: 8500, title: "RTX 3060 12 GB б/у", url: "https://t.me/barakholka_test/5" });
    expect(JSON.stringify(rows)).not.toContain("SECRET");
    expect(ctx.state.get("telegram_offset")).toBe("13");
  });
});

describe("lab: сховище", () => {
  it("не дублює записи й рахує звіт; база окрема", async () => {
    const db = openLabDb(":memory:");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lab-"));
    const f = path.join(dir, "a.txt");
    fs.writeFileSync(f, "RTX 3060 12 GB, 8 000 грн\nRTX 3060 12 GB, 9 000 грн\nRTX 3060 12 GB, 10 000 грн\n");
    const rows = await manual.run(ctxOf({} as Http, { file: f }));
    expect(saveListings(db, rows)).toBe(3);
    expect(saveListings(db, rows)).toBe(0);
    const r = report(db);
    expect(r.bySource[0]).toMatchObject({ n: 3, recognized: 3 });
    expect(r.medians[0]).toMatchObject({ model: "rtx-3060", currency: "UAH", n: 3, median: 9000 });
  });

  it("лабораторія не підключена до застосунку", () => {
    const grep = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? grep(p) : /\.(ts|tsx)$/.test(e.name) && /lab\//.test(fs.readFileSync(p, "utf8").split("\n").filter((l) => /^\s*import\b|from ["']/.test(l)).join("\n")) ? [p] : [];
      });
    expect([...grep(path.join(process.cwd(), "src")), ...grep(path.join(process.cwd(), "worker"))]).toEqual([]);
  });
});
