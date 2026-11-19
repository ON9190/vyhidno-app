import crypto from "node:crypto";
import { MODELS, REGIONS, type Model } from "../catalog";
import { DAY, HOUR } from "../db";
import type { RawListing, Source } from "./types";

/**
 * Демо-джерело: генерує правдоподібні оголошення без звернення до сторонніх
 * сайтів. Посилань на оголошення немає (url = null) — інтерфейс чесно
 * показує, що це демонстраційні дані.
 */

// детермінований генератор для відтворюваних даних
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

const BRANDS: Record<string, string[]> = {
  gpu: ["MSI Ventus", "Gigabyte Eagle", "Asus Dual", "Palit Dual", "Sapphire Pulse", "PowerColor Fighter", "Zotac Twin Edge", "Inno3D"],
  cpu: ["BOX", "OEM", "Tray", ""],
  mobo: ["MSI", "Gigabyte", "Asus Prime", "ASRock"],
  ram: ["Kingston Fury", "Corsair Vengeance", "G.Skill Ripjaws", "Goodram IRDM"],
  ssd: ["Samsung", "Kingston", "WD Blue", "Crucial", "Lexar"],
  psu: ["Chieftec", "be quiet!", "Gamemax", "Deepcool", "Cougar"],
};

const TAILS = ["ідеальний стан", "без ремонтів", "гарантія до весни", "є коробка", "торг", "перевірена", "терміново", "у майнінгу не була", ""];

function titleFor(m: Model, rand: () => number): string {
  const brand = BRANDS[m.category][Math.floor(rand() * BRANDS[m.category].length)];
  const tail = TAILS[Math.floor(rand() * TAILS.length)];
  let core = m.name;
  if (m.category === "gpu") core = m.name.replace(/^RTX/, rand() < 0.5 ? "RTX" : "Nvidia GeForce RTX").replace("GB", rand() < 0.4 ? "гб" : "GB");
  if (m.category === "cpu") core = `AMD ${m.name}`.replace("AMD Core", "Intel Core");
  if (m.category === "mobo") core = `${brand} ${m.name.replace(/^Плата /, "").replace(" DDR4", "")}`;
  if (m.category === "ram") core = `${brand} ${m.name}`;
  if (m.category === "ssd") core = `${brand} ${m.name.replace("SSD ", "")}`;
  if (m.category === "psu") core = `${brand} ${m.name.replace("Блок живлення ", "")}`;
  const lead = m.category === "gpu" ? `${brand} ` : "";
  return `${lead}${core}${tail ? ", " + tail : ""}`.trim();
}

/** Ціна з шумом; частина — справжні знахідки, дуже мала частка — «надто дешево». */
function priceFor(m: Model, condition: "used" | "new", rand: () => number, trend = 1): number {
  const base = condition === "new" ? (m.newPrice ?? Math.round(m.basePrice * 1.35)) : m.basePrice;
  const roll = rand();
  let k: number;
  if (roll < 0.13) k = 0.68 + rand() * 0.14; // знахідка 18–32%
  else if (roll < 0.145) k = 0.38 + rand() * 0.12; // підозріло дешево
  else if (roll < 0.32) k = 1.12 + rand() * 0.2; // завищено
  else k = 0.9 + rand() * 0.2; // звичайно
  const p = base * trend * k;
  const step = p > 5000 ? 100 : 50;
  return Math.max(step, Math.round(p / step) * step);
}

export function makeListing(m: Model, at: number, rand: () => number, trend = 1): RawListing {
  const condition: "used" | "new" = m.newPrice && rand() < 0.18 ? "new" : "used";
  const region = REGIONS[Math.floor(rand() * REGIONS.length)];
  const sellerDays = rand() < 0.08 ? Math.floor(rand() * 10) : 30 + Math.floor(rand() * 2500);
  return {
    sourceId: crypto.randomUUID(),
    title: titleFor(m, rand),
    price: priceFor(m, condition, rand, trend),
    condition,
    region: region.id,
    city: region.city,
    sellerSince: at - sellerDays * DAY,
    sellerListings: sellerDays < 10 ? 1 : 1 + Math.floor(rand() * 40),
    url: null,
    postedAt: at,
  };
}

/** Повільний тренд ціни: деталі поступово дешевшають (≈ −0,1% на день). */
export const trendAt = (daysAgo: number) => 1 + daysAgo * 0.001;

export function demoSource(seed = Date.now() % 1_000_000): Source {
  const rand = rng(seed);
  let last = Date.now();
  return {
    id: "demo",
    async fetchNew(at) {
      const elapsedMin = Math.max(1, (at - last) / 60_000);
      last = at;
      // ≈ 1,5 нового оголошення на хвилину на весь каталог
      const n = Math.min(60, Math.round(elapsedMin * 1.5 * (0.6 + rand() * 0.8)));
      const out: RawListing[] = [];
      for (let i = 0; i < n; i++) {
        const m = MODELS[Math.floor(rand() * MODELS.length)];
        out.push(makeListing(m, at - Math.floor(rand() * Math.min(elapsedMin, 5) * 60_000), rand));
      }
      return out;
    },
    async fetchGone(activeIds, at) {
      void at;
      // знахідки розбирають швидше — це імітує воркер окремо (ingest.ts)
      return activeIds.filter(() => rand() < 0.02);
    },
  };
}

export const DEMO_HOUR = HOUR;
