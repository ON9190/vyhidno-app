const nf = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 });

export const uah = (n: number | null | undefined) => (n == null ? "—" : `${nf.format(Math.round(n)).replace(/ /g, " ")} ₴`);
export const num = (n: number) => nf.format(Math.round(n)).replace(/ /g, " ");

export function ago(ts: number, at = Date.now()): string {
  const s = Math.max(0, Math.round((at - ts) / 1000));
  if (s < 60) return "щойно";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} хв тому`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} год тому`;
  const d = Math.round(h / 24);
  return `${d} ${plural(d, "день", "дні", "днів")} тому`;
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10,
    m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function sellerAge(sinceTs: number | null, at = Date.now()): string {
  if (!sinceTs) return "невідомо";
  const days = Math.floor((at - sinceTs) / 86_400_000);
  if (days < 30) return `${days} ${plural(days, "день", "дні", "днів")}`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} ${plural(months, "місяць", "місяці", "місяців")}`;
  const y = Math.floor(months / 12);
  return `${y} ${plural(y, "рік", "роки", "років")}`;
}

export const dateUk = (ts: number) =>
  new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" }).format(new Date(ts));
