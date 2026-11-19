/** Статистика цін: усічена медіана та класифікація оголошення. */

export const MIN_SAMPLES = 8;
export const DEAL_THRESHOLD = 0.15; // дешевше ринку на 15%+
export const SUSPICIOUS_THRESHOLD = 0.45; // дешевше на 45%+ → підозріло
export const HIGH_THRESHOLD = 0.12; // дорожче ринку на 12%+

export function median(sorted: number[]): number {
  const n = sorted.length;
  if (!n) return NaN;
  const mid = n >> 1;
  return n % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Медіана після відкидання крайніх 10% з кожного боку. null — якщо даних замало. */
export function trimmedMedian(prices: number[], minSamples = MIN_SAMPLES): number | null {
  const clean = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (clean.length < minSamples) return null;
  const cut = Math.floor(clean.length * 0.1);
  const trimmed = clean.slice(cut, clean.length - cut);
  return median(trimmed);
}

export type Flag = "deal" | "normal" | "high" | "suspicious" | "unknown";

export interface Assessment {
  flag: Flag;
  median: number | null;
  discountPct: number | null; // позитивне = дешевше ринку
  savings: number | null;
}

export interface SellerSignals {
  sellerSinceDays?: number | null;
  sellerListings?: number | null;
}

export function assess(price: number, med: number | null, seller: SellerSignals = {}): Assessment {
  if (!med) return { flag: "unknown", median: null, discountPct: null, savings: null };
  const discount = (med - price) / med;
  const savings = med - price;
  let flag: Flag = "normal";
  if (discount >= SUSPICIOUS_THRESHOLD) flag = "suspicious";
  else if (discount >= DEAL_THRESHOLD) {
    // новий акаунт без історії + велика знижка → обережно
    const fresh = (seller.sellerSinceDays ?? 999) < 14 && (seller.sellerListings ?? 99) <= 1;
    flag = fresh && discount >= 0.3 ? "suspicious" : "deal";
  } else if (discount <= -HIGH_THRESHOLD) flag = "high";
  return { flag, median: med, discountPct: Math.round(discount * 1000) / 10, savings };
}
