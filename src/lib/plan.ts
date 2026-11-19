import { HOUR, MIN } from "./db";

/** Межі планів — єдине місце, де вони задаються. */
export const PLAN = {
  free: { wishes: 3, buildsPerMonth: 1, feedDelayMs: 60 * MIN, historyDays: 30, notifyDelayMs: HOUR },
  pro: { wishes: 50, buildsPerMonth: Infinity, feedDelayMs: 0, historyDays: 90, notifyDelayMs: 0 },
  maxPushPerDay: 5,
} as const;

export const PRICES = {
  month: { amount: 79, label: "Місяць", days: 31 },
  year: { amount: 690, label: "Рік", days: 366 },
} as const;
export type Period = keyof typeof PRICES;
