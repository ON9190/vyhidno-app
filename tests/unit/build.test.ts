import { describe, it, expect, beforeEach } from "vitest";
import { freshDb } from "./helpers";
import { pickBuild, estimateFps } from "@/lib/build";
import { ingestRaw } from "@/lib/ingest";
import { getModel, MODELS } from "@/lib/catalog";
import { makeListing, rng } from "@/lib/sources/demo";
import { DAY } from "@/lib/db";

describe("підбір збірки", () => {
  const at = Date.now();
  beforeEach(() => {
    freshDb();
    const rand = rng(42);
    const batch = [];
    for (const m of MODELS) for (let i = 0; i < 6; i++) batch.push(makeListing(m, at - Math.floor(rand() * 3 * DAY), rand));
    ingestRaw("demo", batch, at);
  });

  it("усі деталі сумісні між собою", () => {
    for (const budget of [12000, 20000, 40000]) {
      const r = pickBuild({ game: "beamng", fps: 60, budget });
      if (r.status === "impossible") continue;
      const by = Object.fromEntries(r.parts.map((p) => [p.category, p.model]));
      expect(by.cpu.socket).toBe(by.mobo.socket);
      expect(by.cpu.ramType).toBe(by.ram.ramType);
      expect(by.mobo.ramType).toBe(by.ram.ramType);
      const need = ((by.gpu.tdp ?? 0) + (by.cpu.tdp ?? 0) + 90) * 1.25;
      expect(by.psu.watts).toBeGreaterThanOrEqual(need);
      expect(r.parts).toHaveLength(6);
      expect(r.total).toBe(r.parts.reduce((s, p) => s + p.listing.price, 0));
    }
  });

  it("досягає цілі в межах достатнього бюджету", () => {
    const r = pickBuild({ game: "cs2", fps: 60, budget: 60000 });
    expect(r.status).toBe("ok");
    expect(r.total).toBeLessThanOrEqual(60000);
    expect(r.fpsHigh).toBeGreaterThanOrEqual(60);
  });

  it("чесно каже, коли бюджету не вистачає", () => {
    const r = pickBuild({ game: "cyberpunk", fps: 144, budget: 8000 });
    expect(["over_budget", "impossible"]).toContain(r.status);
    expect(r.note).toBeTruthy();
  });

  it("FPS обмежується слабшим із GPU і CPU", () => {
    const fast = estimateFps(getModel("rtx-4070")!, getModel("ryzen-5-3600")!, "beamng");
    const balanced = estimateFps(getModel("rtx-4070")!, getModel("ryzen-7-5800x3d")!, "beamng");
    expect(balanced).toBeGreaterThan(fast);
  });
});
