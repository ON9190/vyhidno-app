import { extractPrice } from "../prices";
import type { Connector, LabListing } from "../types";
import { clip, finalize } from "./util";

interface Update {
  update_id: number;
  channel_post?: { message_id: number; date: number; text?: string; caption?: string; chat: { id: number; username?: string } };
}

/**
 * Бот, якого ВЛАСНИК каналу сам додав адміністратором: Telegram віддає боту пости цього каналу.
 * Це доступ з дозволу власника (а не масове читання чужих каналів, яке забороняють умови Telegram).
 * Читаємо лише channel_post: повідомлення людей у групах не чіпаємо (персональні дані).
 * Зберігаємо перший рядок поста й ціну; імен, контактів і повного тексту не зберігаємо.
 */
export const telegram: Connector = {
  id: "telegram",
  name: "Telegram: канал, де наш бот є адміном",
  basis: "owner-permission",
  access: "free-key",
  env: ["TELEGRAM_BOT_TOKEN"],
  note: "Створіть бота в @BotFather, власний тестовий канал і додайте бота адміном. Чужі канали: лише з дозволу їхнього адміна.",
  async run(ctx): Promise<LabListing[]> {
    const token = ctx.env.TELEGRAM_BOT_TOKEN!;
    const offset = Number(ctx.state.get("telegram_offset") ?? 0);
    const url = `https://api.telegram.org/bot${token}/getUpdates?timeout=0&limit=100&offset=${offset}&allowed_updates=${encodeURIComponent('["channel_post"]')}`;
    const res = await ctx.http.get(url, { mode: "api" });
    if (res.status !== 200) throw new Error(`Telegram відповів ${res.status}: перевірте токен бота`);
    const body = JSON.parse(res.text) as { ok: boolean; result?: Update[] };
    if (!body.ok) throw new Error("Telegram: ok=false");
    const out: LabListing[] = [];
    let max = offset - 1;
    for (const u of body.result ?? []) {
      max = Math.max(max, u.update_id);
      const post = u.channel_post;
      const text = post?.text ?? post?.caption;
      if (!post || !text) continue;
      const p = extractPrice(text);
      if (!p) continue;
      out.push(
        finalize({
          source: `telegram:${post.chat.username ?? post.chat.id}`,
          sourceId: `${post.chat.id}:${post.message_id}`,
          title: clip(text.split("\n")[0] || text),
          ...p,
          url: post.chat.username ? `https://t.me/${post.chat.username}/${post.message_id}` : null,
          postedAt: post.date * 1000,
        })
      );
    }
    if (max >= offset) ctx.state.set("telegram_offset", String(max + 1));
    return out;
  },
};
