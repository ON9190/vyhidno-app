import type { Condition } from "./types";

const NUM = String.raw`(?:\d{1,3}(?:[  .,]\d{3})+|\d+(?:[.,]\d{1,2})?)`;
const SYM: Record<string, string> = { $: "USD", "€": "EUR", "₴": "UAH" };
const WORDS: [RegExp, string][] = [
  [/^(грн|гривн\S*|uah|hrn)$/i, "UAH"],
  [/^(usd|дол\S*|бакс\S*)$/i, "USD"],
  [/^(eur|євро|euro)$/i, "EUR"],
  [/^(pln|zł|zl|злот\S*)$/i, "PLN"],
];
// Символ валюти після числа не рахується, якщо одразу за ним іде наступне число («6600 $140» — це $140, а не 6600 $).
const RE = new RegExp(String.raw`(?:([$€₴])\s*(${NUM}))|(?:(${NUM})\s*([$€₴](?!\s*\d)|[^\s\d.,;:()$€₴]{1,12}))`, "giu");

function toNumber(raw: string): number {
  const s = raw.replace(/[ \s]/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}

/** Перша ціна з валютою в тексті («8 000 грн», «$120», «3500₴»). Без валюти ціни немає: не вгадуємо. */
export function extractPrice(text: string): { price: number; currency: string } | null {
  for (const m of text.matchAll(RE)) {
    const tok = m[1] ?? m[4];
    const currency = SYM[tok] ?? WORDS.find(([re]) => re.test(tok))?.[1];
    if (!currency) continue;
    const price = toNumber(m[2] ?? m[3]);
    if (Number.isFinite(price) && price > 0) return { price, currency };
  }
  return null;
}

const USED = new Set(["б/у", "бу", "б.у", "used", "вживаний", "вживана", "вживане", "refurbished", "pre-owned"]);
const NEW = new Set(["новий", "нова", "нове", "нові", "new", "sealed", "запечатаний", "запечатана"]);

export function guessCondition(text: string): Condition {
  const t = text.toLowerCase();
  if (t.includes("як нов") || t.includes("like new")) return "used";
  const words = t.match(/[\p{L}\p{N}\/.]+/gu) ?? [];
  if (words.some((w) => USED.has(w.replace(/\.$/, "")))) return "used";
  if (words.some((w) => NEW.has(w))) return "new";
  return "unknown";
}
