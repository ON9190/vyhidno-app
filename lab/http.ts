import { hostDecision, type AllowEntry } from "./policy";
import { parseRobots, robotsAllows, type RobotsRules } from "./robots";
import type { Http, HttpOpts, HttpResult } from "./types";

export const USER_AGENT = "VyhidnoLab/0.1 (local test; no login; respects robots.txt)";

export interface HttpOptions {
  allow: AllowEntry[];
  fetchImpl?: typeof fetch;
  /** пауза між запитами до одного хоста, мс (за замовчуванням 2000) */
  delayMs?: number;
  maxBytes?: number;
}

/**
 * Ввічливий клієнт: чесний User-Agent, жодних cookie й авторизації, перевірка політики на КОЖНОМУ кроці
 * (включно з перенаправленнями), robots.txt для web-режиму, пауза між запитами, ліміт розміру відповіді.
 * Токени в URL (Telegram) не логуються: клієнт нічого не пише в журнал сам.
 */
export function createHttp(o: HttpOptions): Http {
  const f = o.fetchImpl ?? fetch;
  const delay = o.delayMs ?? 2000;
  const maxBytes = o.maxBytes ?? 2_000_000;
  const last = new Map<string, number>();
  const robots = new Map<string, RobotsRules | "blocked">();
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function throttle(host: string) {
    const wait = (last.get(host) ?? 0) + delay - Date.now();
    if (wait > 0) await sleep(wait);
    last.set(host, Date.now());
  }

  async function rulesFor(u: URL): Promise<RobotsRules | "blocked"> {
    const cached = robots.get(u.host);
    if (cached) return cached;
    await throttle(u.host);
    const res = await f(`${u.origin}/robots.txt`, { headers: { "User-Agent": USER_AGENT }, redirect: "follow", signal: AbortSignal.timeout(15000) });
    // RFC 9309: 4xx — обмежень немає; 5xx — вважаємо, що все заборонено
    const r: RobotsRules | "blocked" = res.status >= 500 ? "blocked" : res.ok ? parseRobots(await res.text(), USER_AGENT) : { allow: [], disallow: [] };
    robots.set(u.host, r);
    return r;
  }

  async function request(method: "GET" | "POST", url: string, body: string | undefined, opts: HttpOpts): Promise<HttpResult> {
    let current = url;
    let m = method;
    let b = body;
    for (let hop = 0; hop < 4; hop++) {
      const u = new URL(current);
      if (u.protocol !== "https:" && !(u.protocol === "http:" && opts.mode === "web")) throw new Error(`заборонений протокол ${u.protocol}`);
      if (u.username || u.password) throw new Error("URL з обліковими даними заборонений");
      const d = hostDecision(u.hostname, opts.mode, o.allow);
      if (!d.ok) throw new Error(d.reason);
      if (opts.mode === "web") {
        const rules = await rulesFor(u);
        if (rules === "blocked" || !robotsAllows(rules, u.pathname + u.search)) throw new Error(`robots.txt забороняє ${u.hostname}${u.pathname}`);
        await throttle(u.host);
      }
      const res = await f(current, {
        method: m,
        headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...opts.headers },
        body: b,
        redirect: "manual",
        credentials: "omit",
        signal: AbortSignal.timeout(15000),
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get("location");
        if (!loc) break;
        current = new URL(loc, current).toString();
        if (res.status === 303 || ((res.status === 301 || res.status === 302) && m === "POST")) ((m = "GET"), (b = undefined));
        continue;
      }
      const text = await res.text();
      if (text.length > maxBytes) throw new Error("відповідь завелика");
      return { status: res.status, text };
    }
    throw new Error("забагато перенаправлень");
  }

  return {
    get: (url, opts) => request("GET", url, undefined, opts),
    post: (url, body, opts) => request("POST", url, body, opts),
  };
}
