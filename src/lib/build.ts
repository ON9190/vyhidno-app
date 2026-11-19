import { z } from "zod";
import { db, now, DAY } from "./db";
import { MODELS, getModel, type Model, type Category } from "./catalog";
import type { Listing } from "./listings";

/**
 * Вимоги ігор для 1080p, високі налаштування. gpu60/cpu60 — "очки"
 * продуктивності (RTX 3060 = 100, Ryzen 5 5600 = 100), за яких гра дає ≈60 FPS.
 * Оцінка орієнтовна: реальний FPS залежить від сцени, драйверів і налаштувань.
 */
export const GAMES = [
  { id: "cs2", name: "Counter-Strike 2", gpu60: 40, cpu60: 50, ram: 16 },
  { id: "valorant", name: "Valorant", gpu60: 25, cpu60: 40, ram: 16 },
  { id: "fortnite", name: "Fortnite", gpu60: 70, cpu60: 70, ram: 16 },
  { id: "gta5", name: "GTA V", gpu60: 45, cpu60: 60, ram: 16 },
  { id: "cyberpunk", name: "Cyberpunk 2077", gpu60: 120, cpu60: 85, ram: 16 },
  { id: "beamng", name: "BeamNG.drive", gpu60: 85, cpu60: 95, ram: 16 },
  { id: "ets2", name: "Euro Truck Simulator 2", gpu60: 55, cpu60: 75, ram: 16 },
  { id: "fs25", name: "Farming Simulator 25", gpu60: 90, cpu60: 80, ram: 16 },
] as const;
export type GameId = (typeof GAMES)[number]["id"];

export const buildSchema = z.object({
  game: z.enum(GAMES.map((g) => g.id) as [GameId, ...GameId[]]),
  fps: z.coerce.number().refine((v) => [60, 100, 144].includes(v), "Оберіть 60, 100 або 144 FPS."),
  budget: z.coerce.number().int().min(5000, "Мінімальний бюджет — 5 000 ₴.").max(200_000, "Максимальний бюджет — 200 000 ₴."),
});
export type BuildInput = z.infer<typeof buildSchema>;

export interface BuildPart {
  category: Category;
  model: Model;
  listing: Pick<Listing, "id" | "price" | "city" | "condition" | "posted_at">;
}
export interface BuildResult {
  status: "ok" | "over_budget" | "impossible";
  parts: BuildPart[];
  total: number;
  fpsLow: number;
  fpsHigh: number;
  newPriceEstimate: number;
  note?: string;
}

export function estimateFps(gpu: Model, cpu: Model, gameId: GameId): number {
  const g = GAMES.find((x) => x.id === gameId)!;
  const gpuFps = (60 * (gpu.perf ?? 0)) / g.gpu60;
  const cpuFps = (60 * (cpu.perf ?? 0)) / g.cpu60;
  return Math.round(Math.min(gpuFps, cpuFps * 1.05));
}

/** Найдешевше активне оголошення кожної моделі (б/у або нове, без підозрілих). */
function cheapestByModel(at: number): Map<string, BuildPart["listing"]> {
  const rows = db()
    .prepare(
      `SELECT model_id, id, price, city, condition, posted_at FROM listings
       WHERE gone_at IS NULL AND model_id IS NOT NULL AND flag != 'suspicious' AND posted_at >= ?
       ORDER BY price ASC`
    )
    .all(at - 7 * DAY) as (BuildPart["listing"] & { model_id: string })[];
  const map = new Map<string, BuildPart["listing"]>();
  for (const r of rows) if (!map.has(r.model_id)) map.set(r.model_id, { id: r.id, price: r.price, city: r.city, condition: r.condition, posted_at: r.posted_at });
  return map;
}

export function pickBuild(input: BuildInput, at = now()): BuildResult {
  const cheapest = cheapestByModel(at);
  const avail = (c: Category) => MODELS.filter((m) => m.category === c && cheapest.has(m.id));
  const gpus = avail("gpu"),
    cpus = avail("cpu"),
    mobos = avail("mobo"),
    rams = avail("ram"),
    ssds = avail("ssd").filter((m) => (m.capacityGb ?? 0) >= 500),
    psus = avail("psu");
  const price = (m: Model) => cheapest.get(m.id)!.price;
  const minBy = <T>(arr: T[], f: (x: T) => number) => arr.reduce<T | undefined>((b, x) => (b === undefined || f(x) < f(b) ? x : b), undefined);

  type Cand = { parts: Model[]; total: number; fps: number };
  let bestFit: Cand | null = null; // цілі досягнуто, найдешевша
  let bestUnder: Cand | null = null; // у бюджеті, найвищий FPS
  const ssd = minBy(ssds, price);
  if (!ssd) return { status: "impossible", parts: [], total: 0, fpsLow: 0, fpsHigh: 0, newPriceEstimate: 0, note: "Зараз немає накопичувачів в оголошеннях." };

  for (const cpu of cpus) {
    const mobo = minBy(
      mobos.filter((m) => m.socket === cpu.socket && m.ramType === cpu.ramType),
      price
    );
    const ram = minBy(
      rams.filter((m) => m.ramType === cpu.ramType && (m.ramGb ?? 0) >= 16),
      price
    );
    if (!mobo || !ram) continue;
    for (const gpu of gpus) {
      const need = Math.round(((gpu.tdp ?? 150) + (cpu.tdp ?? 65) + 90) * 1.25);
      const psu = minBy(
        psus.filter((m) => (m.watts ?? 0) >= need),
        price
      );
      if (!psu) continue;
      const parts = [gpu, cpu, mobo, ram, ssd, psu];
      const total = parts.reduce((s, m) => s + price(m), 0);
      const fps = estimateFps(gpu, cpu, input.game);
      const c = { parts, total, fps };
      if (fps >= input.fps && (!bestFit || total < bestFit.total)) bestFit = c;
      if (total <= input.budget && (!bestUnder || fps > bestUnder.fps || (fps === bestUnder.fps && total < bestUnder.total))) bestUnder = c;
    }
  }

  const toResult = (c: Cand, status: BuildResult["status"], note?: string): BuildResult => ({
    status,
    parts: c.parts.map((m) => ({ category: m.category, model: m, listing: cheapest.get(m.id)! })),
    total: c.total,
    fpsLow: Math.round(c.fps * 0.88),
    fpsHigh: Math.round(c.fps * 1.12),
    newPriceEstimate: c.parts.reduce((s, m) => s + (m.newPrice ?? Math.round(m.basePrice * 1.35)), 0),
    note,
  });

  if (bestFit && bestFit.total <= input.budget) return toResult(bestFit, "ok");
  if (bestUnder)
    return toResult(
      bestUnder,
      "over_budget",
      bestFit ? `Для ${input.fps} FPS потрібно ≈ ${bestFit.total.toLocaleString("uk-UA")} ₴. Ось найкраще в межах вашого бюджету.` : `${input.fps} FPS з поточних оголошень не досягти. Ось найкраще в межах бюджету.`
    );
  if (bestFit) return toResult(bestFit, "over_budget", "У межах бюджету нічого не знайшлося. Ось найдешевша збірка, що досягає цілі.");
  return { status: "impossible", parts: [], total: 0, fpsLow: 0, fpsHigh: 0, newPriceEstimate: 0, note: "Зараз не вистачає деталей в оголошеннях. Спробуйте пізніше." };
}

export function buildsThisMonth(userId: number, at = now()) {
  const d = new Date(at);
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return (db().prepare("SELECT COUNT(*) n FROM builds WHERE user_id = ? AND created_at >= ?").get(userId, start) as { n: number }).n;
}

export function saveBuild(userId: number, input: BuildInput, result: BuildResult) {
  db()
    .prepare("INSERT INTO builds (user_id, created_at, input, result) VALUES (?, ?, ?, ?)")
    .run(userId, now(), JSON.stringify(input), JSON.stringify({ ...result, parts: result.parts.map((p) => ({ ...p, model: p.model.id })) }));
}

export const partLabel = (c: Category) => ({ gpu: "Відеокарта", cpu: "Процесор", mobo: "Материнська плата", ram: "Пам'ять", ssd: "Накопичувач", psu: "Блок живлення" })[c];
export { getModel };
