import crypto from "node:crypto";
import { recognize } from "../../src/lib/recognize";
import { guessCondition } from "../prices";
import type { Condition, LabListing } from "../types";

export const shortHash = (s: string) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

export const clip = (s: string, n = 160) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** Спільне завершення: модель розпізнаємо тим самим розпізнавачем, що й застосунок. */
export function finalize(p: Omit<LabListing, "modelId" | "condition" | "location" | "shipsToUA" | "url" | "postedAt"> & Partial<LabListing>): LabListing {
  const condition: Condition = p.condition ?? guessCondition(p.title);
  return {
    location: null,
    shipsToUA: null,
    url: null,
    postedAt: null,
    ...p,
    title: clip(p.title),
    condition,
    modelId: recognize(p.title)?.id ?? null,
  };
}
