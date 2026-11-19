import { describe, it, expect } from "vitest";
import { recognize, normalizeTitle } from "@/lib/recognize";
import { MODELS } from "@/lib/catalog";

const cases: [string, string | null][] = [
  ["MSI Ventus RTX 3060 12GB", "rtx-3060"],
  ["Відеокарта ртх 3060 12 гб, ідеал", "rtx-3060"],
  ["Gigabyte RTX 3060 Ti 8GB Eagle", "rtx-3060-ti"],
  ["nvidia geforce rtx 4060 ti", "rtx-4060-ti"],
  ["RTX 4060 8 GB Palit", "rtx-4060"],
  ["Sapphire Pulse RX 6600 8gb", "rx-6600"],
  ["RX 6650 XT Fighter", "rx-6650-xt"],
  ["GTX 1660 Super 6Gb", "gtx-1660-super"],
  ["AMD Ryzen 5 5600 BOX", "ryzen-5-5600"],
  ["Ryzen 5 5600X", null], // 5600X немає в каталозі — не плутаємо з 5600
  ["Ryzen 7 5800X3D", "ryzen-7-5800x3d"],
  ["Intel Core i5-12400F OEM", "i5-12400f"],
  ["Kingston Fury 16 GB DDR4 3200", "ram-16-ddr4"],
  ["Пам'ять DDR5 2x16 6000", "ram-32-ddr5"],
  ["Samsung NVMe 1 TB 970 evo", "ssd-nvme-1tb"],
  ["Chieftec 650 Вт Bronze", "psu-650"],
  ["Asus Prime B550-Plus", "mb-b550"],
  ["Ноутбук Lenovo", null],
];

describe("розпізнавання моделі", () => {
  it.each(cases)("%s → %s", (title, id) => {
    expect(recognize(title)?.id ?? null).toBe(id);
  });
  it("нормалізує кирилицю і одиниці", () => {
    expect(normalizeTitle("16ГБ  DDR4 | 650Вт")).toBe("16 gb ddr4 650w");
  });
  it("кожна модель каталогу розпізнає свою назву", () => {
    for (const m of MODELS) expect(recognize(m.name)?.id, m.name).toBe(m.id);
  });
});
