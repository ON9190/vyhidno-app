import { extractPrice } from "../prices";
import type { Connector, LabListing } from "../types";
import { finalize, shortHash } from "./util";

const ENT: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " " };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => ENT[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const strip = (s: string) => decode(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? strip(m[1]) : undefined;
}

export interface FeedItem {
  title: string;
  link: string | null;
  id: string | null;
  date: number | null;
  text: string;
}

/** RSS 2.0 і Atom. Опис використовуємо лише щоб знайти ціну; сам опис не зберігаємо. */
export function parseFeed(xml: string): FeedItem[] {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  return blocks.map((b) => {
    const href = b.match(/<link\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
    const date = Date.parse(tag(b, "pubDate") ?? tag(b, "updated") ?? tag(b, "published") ?? "");
    return {
      title: tag(b, "title") ?? "",
      link: href ?? tag(b, "link") ?? null,
      id: tag(b, "guid") ?? tag(b, "id") ?? null,
      date: Number.isFinite(date) ? date : null,
      text: [tag(b, "description"), tag(b, "summary"), tag(b, "content")].filter(Boolean).join(" "),
    };
  });
}

/**
 * Стрічка, яку сайт сам публікує для читання. Усе одно потрібен запис у lab/allowlist.json
 * (правила сайту можуть обмежувати повторне використання), а robots.txt перевіряється.
 */
export const rss: Connector = {
  id: "rss",
  name: "RSS/Atom-стрічка",
  basis: "published-feed",
  access: "none",
  env: [],
  note: "Лише для сайтів із записом у lab/allowlist.json. Параметр --feed=https://…",
  async run(ctx): Promise<LabListing[]> {
    const feed = ctx.args.feed;
    if (!feed) throw new Error("вкажіть --feed=https://…");
    const res = await ctx.http.get(feed, { mode: "web", headers: { Accept: "application/rss+xml, application/atom+xml, text/xml, */*" } });
    if (res.status !== 200) throw new Error(`стрічка відповіла ${res.status}`);
    const host = new URL(feed).hostname;
    const out: LabListing[] = [];
    for (const it of parseFeed(res.text)) {
      const p = extractPrice(it.title) ?? extractPrice(it.text);
      if (!it.title || !p) continue;
      out.push(finalize({ source: `rss:${host}`, sourceId: it.id ?? it.link ?? shortHash(it.title), title: it.title, ...p, url: it.link, postedAt: it.date }));
    }
    return out;
  },
};
