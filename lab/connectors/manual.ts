import fs from "node:fs";
import path from "node:path";
import { extractPrice } from "../prices";
import type { Connector, LabListing } from "../types";
import { finalize, shortHash } from "./util";

/**
 * Імпорт файлу, який дав сам користувач: JSON-масив або текст (один пост/оголошення в рядку, ціна з валютою всередині).
 * Мережі немає взагалі, тож це найчистіший спосіб налагодити розпізнавання й ціни.
 */
export const manual: Connector = {
  id: "manual",
  name: "Імпорт файлу (ваші дані)",
  basis: "user-supplied",
  access: "none",
  env: [],
  note: "Дані дає користувач. Мережі й ризику немає. Параметр --file=шлях.json|.txt",
  async run(ctx): Promise<LabListing[]> {
    const file = ctx.args.file;
    if (!file) throw new Error("вкажіть --file=шлях (JSON-масив або текст, один запис у рядку)");
    const text = fs.readFileSync(file, "utf8");
    const source = `manual:${path.basename(file)}`;
    const out: LabListing[] = [];

    if (file.toLowerCase().endsWith(".json")) {
      const items = JSON.parse(text) as Record<string, unknown>[];
      for (const it of items) {
        const title = String(it.title ?? "").trim();
        const price = Number(it.price);
        if (!title || !Number.isFinite(price) || price <= 0) continue;
        out.push(
          finalize({
            source,
            sourceId: String(it.id ?? shortHash(`${title}|${price}`)),
            title,
            price,
            currency: String(it.currency ?? "UAH").toUpperCase(),
            condition: it.condition === "used" || it.condition === "new" ? it.condition : undefined,
            location: it.location ? String(it.location) : null,
            shipsToUA: typeof it.shipsToUA === "boolean" ? it.shipsToUA : null,
            url: it.url ? String(it.url) : null,
          })
        );
      }
      return out;
    }

    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const p = extractPrice(line);
      if (!p) continue;
      out.push(finalize({ source, sourceId: shortHash(line), title: line, ...p }));
    }
    return out;
  },
};
