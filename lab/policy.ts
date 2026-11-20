import fs from "node:fs";
import type { Mode } from "./types";

/** Запис про те, що правила сайту перевірено людиною. Без нього мережевий запит до сайту не виконується. */
export interface AllowEntry {
  host: string;
  tosUrl: string; //                 де прочитали правила
  tosCheckedAt: string; //           коли (YYYY-MM-DD)
  automatedAccessAllowed: boolean; // правила прямо дозволяють автоматичний доступ для такого використання
  quote: string; //                  коротка цитата з правил, на яку спираємося
  permission?: string; //            для сайтів, що вимагають дозволу: від кого й коли отримано
}

export type Decision = { ok: true } | { ok: false; reason: string };
const ok: Decision = { ok: true };
const no = (reason: string): Decision => ({ ok: false, reason });

/** Єдині хости, до яких ходять вбудовані API-конектори. */
export const BUILTIN_API_HOSTS = new Set(["api.ebay.com", "api.telegram.org"]);
export const REVIEW_AFTER_DAYS = 180;

/** Заборонено завжди: запис в allowlist не діє. */
export const DENY: { re: RegExp; reason: string }[] = [
  {
    re: /(^|\.)(facebook|fb|instagram|threads)\.(com|net|me)$/i,
    reason: "Meta забороняє автоматичний збір даних без попереднього дозволу, а Marketplace потребує входу в акаунт",
  },
];

/** Дозволено лише з письмовим дозволом власника (поле permission). */
export const NEEDS_PERMISSION: { re: RegExp; reason: string }[] = [
  { re: /(^|\.)olx\.[a-z.]+$/i, reason: "OLX: потрібен письмовий дозвіл або партнерський доступ" },
  { re: /(^|\.)aliexpress\.[a-z.]+$/i, reason: "AliExpress: за повідомленнями умови забороняють систематичний збір без письмової згоди" },
  { re: /(^|\.)allegro\.[a-z.]+$/i, reason: "Allegro: пошук офіційно лише через API для верифікованих застосунків" },
  { re: /(^|\.)ebay\.[a-z.]+$/i, reason: "eBay: є офіційний API, сторінки сайту не потрібні" },
];

export function hostDecision(host: string, mode: Mode, allow: AllowEntry[], now = Date.now()): Decision {
  host = host.toLowerCase();
  const denied = DENY.find((d) => d.re.test(host));
  if (denied) return no(`${denied.reason} (заборонено завжди, запис в allowlist не діє)`);
  if (mode === "api") return BUILTIN_API_HOSTS.has(host) ? ok : no(`${host} не входить до офіційних API-хостів лабораторії`);

  const entry = allow.find((e) => host === e.host.toLowerCase() || host.endsWith("." + e.host.toLowerCase()));
  if (!entry) return no(`немає запису в lab/allowlist.json для ${host}: спершу прочитайте правила сайту й внесіть запис`);
  if (!/^https:\/\//i.test(entry.tosUrl ?? "")) return no(`запис для ${entry.host}: потрібне посилання tosUrl на правила (https)`);
  const checked = Date.parse(entry.tosCheckedAt ?? "");
  if (!Number.isFinite(checked)) return no(`запис для ${entry.host}: некоректна дата tosCheckedAt (потрібно YYYY-MM-DD)`);
  if (now - checked > REVIEW_AFTER_DAYS * 86_400_000) return no(`запис для ${entry.host} застарів (понад ${REVIEW_AFTER_DAYS} днів): перечитайте правила й оновіть дату`);
  if (entry.automatedAccessAllowed !== true) return no(`запис для ${entry.host}: правила не дозволяють автоматичний доступ`);
  if ((entry.quote ?? "").trim().length < 10) return no(`запис для ${entry.host}: потрібна цитата з правил (поле quote)`);
  const perm = NEEDS_PERMISSION.find((p) => p.re.test(host));
  if (perm && !(entry.permission ?? "").trim()) return no(`${perm.reason}: у записі потрібне поле permission`);
  return ok;
}

export function loadAllowlist(file: string): { entries: AllowEntry[]; error?: string } {
  try {
    if (!fs.existsSync(file)) return { entries: [] };
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(data) ? { entries: data as AllowEntry[] } : { entries: [], error: "allowlist.json має бути масивом" };
  } catch (e) {
    return { entries: [], error: `allowlist.json: ${(e as Error).message}` };
  }
}
