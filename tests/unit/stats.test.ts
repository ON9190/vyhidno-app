import { describe, it, expect } from "vitest";
import { trimmedMedian, assess, median } from "@/lib/stats";

describe("статистика цін", () => {
  it("медіана парної і непарної вибірки", () => {
    expect(median([1, 2, 3])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3);
  });
  it("усічена медіана ігнорує викиди", () => {
    const prices = [100, 9000, 9100, 9200, 8900, 8800, 9000, 9050, 8950, 99999];
    expect(trimmedMedian(prices)).toBe(9000);
  });
  it("повертає null, якщо даних замало", () => {
    expect(trimmedMedian([1, 2, 3])).toBeNull();
  });
  it("класифікує ціни", () => {
    expect(assess(7400, 8900).flag).toBe("deal");
    expect(assess(8800, 8900).flag).toBe("normal");
    expect(assess(10500, 8900).flag).toBe("high");
    expect(assess(4000, 8900).flag).toBe("suspicious");
    expect(assess(5000, null).flag).toBe("unknown");
  });
  it("велика знижка від нового акаунта — підозріло", () => {
    expect(assess(6000, 8900, { sellerSinceDays: 2, sellerListings: 1 }).flag).toBe("suspicious");
    expect(assess(6000, 8900, { sellerSinceDays: 900, sellerListings: 12 }).flag).toBe("deal");
  });
  it("рахує вигоду", () => {
    const a = assess(7400, 8900);
    expect(a.savings).toBe(1500);
    expect(a.discountPct).toBeCloseTo(16.9, 1);
  });
});
