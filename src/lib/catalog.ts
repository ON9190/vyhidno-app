/**
 * Каталог моделей. Ціни — орієнтовні медіани б/у ринку для демо-джерела;
 * реальна оцінка завжди рахується з фактичних оголошень (див. stats.ts).
 */
export type Category = "gpu" | "cpu" | "mobo" | "ram" | "ssd" | "psu";

export interface Model {
  id: string; // стабільний ключ і slug для URL
  name: string;
  category: Category;
  basePrice: number; // орієнтир для демо, грн
  newPrice?: number; // орієнтовна ціна нової в магазині
  match: RegExp[]; // будь-який збіг = кандидат; перемагає найдовший збіг
  exclude?: RegExp[];
  // характеристики для підбору збірки
  perf?: number; // GPU: RTX 3060 = 100; CPU: Ryzen 5 5600 = 100
  tdp?: number;
  socket?: "AM4" | "AM5" | "LGA1700" | "LGA1200";
  ramType?: "DDR4" | "DDR5";
  ramGb?: number;
  capacityGb?: number;
  watts?: number;
}

const r = (s: string) => new RegExp(s, "i");

export const CATEGORIES: { id: Category; name: string; short: string }[] = [
  { id: "gpu", name: "Відеокарти", short: "GPU" },
  { id: "cpu", name: "Процесори", short: "CPU" },
  { id: "mobo", name: "Материнські плати", short: "MB" },
  { id: "ram", name: "Оперативна пам'ять", short: "RAM" },
  { id: "ssd", name: "Накопичувачі", short: "SSD" },
  { id: "psu", name: "Блоки живлення", short: "PSU" },
];

export const MODELS: Model[] = [
  // ── GPU ─────────────────────────────────────────────
  { id: "gtx-1650", name: "GTX 1650 4 GB", category: "gpu", basePrice: 3300, newPrice: 5600, perf: 45, tdp: 75, match: [r("gtx\\s*1650")], exclude: [r("1650\\s*super")] },
  { id: "gtx-1660-super", name: "GTX 1660 Super 6 GB", category: "gpu", basePrice: 4300, newPrice: 7200, perf: 70, tdp: 125, match: [r("gtx\\s*1660\\s*s(uper)?\\b")] },
  { id: "rtx-2060", name: "RTX 2060 6 GB", category: "gpu", basePrice: 5200, perf: 82, tdp: 160, match: [r("rtx\\s*2060")], exclude: [r("2060\\s*super")] },
  { id: "rtx-3050", name: "RTX 3050 8 GB", category: "gpu", basePrice: 5600, newPrice: 8600, perf: 72, tdp: 130, match: [r("rtx\\s*3050")] },
  { id: "rtx-3060", name: "RTX 3060 12 GB", category: "gpu", basePrice: 8900, newPrice: 12500, perf: 100, tdp: 170, match: [r("(rtx|ртх)\\s*3060"), r("\\b3060\\s*12\\s*gb")], exclude: [r("3060\\s*ti")] },
  { id: "rtx-3060-ti", name: "RTX 3060 Ti 8 GB", category: "gpu", basePrice: 10500, perf: 125, tdp: 200, match: [r("(rtx|ртх)?\\s*3060\\s*ti\\b")] },
  { id: "rtx-3070", name: "RTX 3070 8 GB", category: "gpu", basePrice: 12500, perf: 140, tdp: 220, match: [r("(rtx|ртх)\\s*3070")], exclude: [r("3070\\s*ti")] },
  { id: "rtx-4060", name: "RTX 4060 8 GB", category: "gpu", basePrice: 11000, newPrice: 13500, perf: 118, tdp: 115, match: [r("(rtx|ртх)\\s*4060")], exclude: [r("4060\\s*ti")] },
  { id: "rtx-4060-ti", name: "RTX 4060 Ti 8 GB", category: "gpu", basePrice: 14000, newPrice: 17500, perf: 140, tdp: 160, match: [r("(rtx|ртх)?\\s*4060\\s*ti\\b")] },
  { id: "rtx-4070", name: "RTX 4070 12 GB", category: "gpu", basePrice: 21000, newPrice: 26000, perf: 180, tdp: 200, match: [r("(rtx|ртх)\\s*4070")], exclude: [r("4070\\s*(ti|super)")] },
  { id: "rx-580", name: "RX 580 8 GB", category: "gpu", basePrice: 2600, perf: 60, tdp: 185, match: [r("rx\\s*580")] },
  { id: "rx-5700-xt", name: "RX 5700 XT 8 GB", category: "gpu", basePrice: 6500, perf: 105, tdp: 225, match: [r("rx\\s*5700\\s*xt")] },
  { id: "rx-6600", name: "RX 6600 8 GB", category: "gpu", basePrice: 6300, newPrice: 9000, perf: 98, tdp: 132, match: [r("rx\\s*6600")], exclude: [r("6600\\s*xt")] },
  { id: "rx-6650-xt", name: "RX 6650 XT 8 GB", category: "gpu", basePrice: 7800, perf: 115, tdp: 180, match: [r("rx\\s*6650\\s*xt")] },
  { id: "rx-6700-xt", name: "RX 6700 XT 12 GB", category: "gpu", basePrice: 10000, perf: 135, tdp: 230, match: [r("rx\\s*6700\\s*xt")] },
  { id: "rx-7600", name: "RX 7600 8 GB", category: "gpu", basePrice: 9500, newPrice: 11500, perf: 120, tdp: 165, match: [r("rx\\s*7600")], exclude: [r("7600\\s*xt")] },

  // ── CPU ─────────────────────────────────────────────
  { id: "ryzen-5-3600", name: "Ryzen 5 3600", category: "cpu", basePrice: 1900, perf: 80, tdp: 65, socket: "AM4", ramType: "DDR4", match: [r("ryzen\\s*5\\s*3600"), r("\\br5\\s*3600")], exclude: [r("3600\\s*x\\b")] },
  { id: "ryzen-5-5600", name: "Ryzen 5 5600", category: "cpu", basePrice: 3600, newPrice: 4600, perf: 100, tdp: 65, socket: "AM4", ramType: "DDR4", match: [r("ryzen\\s*5\\s*5600"), r("\\br5\\s*5600")], exclude: [r("5600\\s*(x|g)\\b")] },
  { id: "ryzen-7-5700x", name: "Ryzen 7 5700X", category: "cpu", basePrice: 5200, newPrice: 6300, perf: 112, tdp: 65, socket: "AM4", ramType: "DDR4", match: [r("ryzen\\s*7\\s*5700\\s*x\\b"), r("\\br7\\s*5700x")], exclude: [r("5700x3d")] },
  { id: "ryzen-7-5800x3d", name: "Ryzen 7 5800X3D", category: "cpu", basePrice: 9500, perf: 140, tdp: 105, socket: "AM4", ramType: "DDR4", match: [r("5800\\s*x3d")] },
  { id: "ryzen-5-7600", name: "Ryzen 5 7600", category: "cpu", basePrice: 6800, newPrice: 8200, perf: 130, tdp: 65, socket: "AM5", ramType: "DDR5", match: [r("ryzen\\s*5\\s*7600"), r("\\br5\\s*7600")], exclude: [r("7600\\s*x\\b")] },
  { id: "i3-12100f", name: "Core i3-12100F", category: "cpu", basePrice: 2600, newPrice: 3400, perf: 85, tdp: 58, socket: "LGA1700", ramType: "DDR4", match: [r("i3[\\s-]*12100f?")] },
  { id: "i5-10400f", name: "Core i5-10400F", category: "cpu", basePrice: 2200, perf: 75, tdp: 65, socket: "LGA1200", ramType: "DDR4", match: [r("i5[\\s-]*10400f?")] },
  { id: "i5-12400f", name: "Core i5-12400F", category: "cpu", basePrice: 3800, newPrice: 4700, perf: 105, tdp: 65, socket: "LGA1700", ramType: "DDR4", match: [r("i5[\\s-]*12400f?")] },
  { id: "i5-13400f", name: "Core i5-13400F", category: "cpu", basePrice: 5600, newPrice: 6900, perf: 115, tdp: 65, socket: "LGA1700", ramType: "DDR4", match: [r("i5[\\s-]*13400f?")] },
  { id: "i7-12700kf", name: "Core i7-12700KF", category: "cpu", basePrice: 8500, perf: 140, tdp: 125, socket: "LGA1700", ramType: "DDR4", match: [r("i7[\\s-]*12700k")] },

  // ── Материнські плати ───────────────────────────────
  { id: "mb-b450", name: "Плата AM4 B450", category: "mobo", basePrice: 1700, socket: "AM4", ramType: "DDR4", match: [r("\\bb450")] },
  { id: "mb-b550", name: "Плата AM4 B550", category: "mobo", basePrice: 2600, newPrice: 3600, socket: "AM4", ramType: "DDR4", match: [r("\\bb550")] },
  { id: "mb-a620", name: "Плата AM5 A620", category: "mobo", basePrice: 3200, newPrice: 3900, socket: "AM5", ramType: "DDR5", match: [r("\\ba620")] },
  { id: "mb-b650", name: "Плата AM5 B650", category: "mobo", basePrice: 4300, newPrice: 5600, socket: "AM5", ramType: "DDR5", match: [r("\\bb650")] },
  { id: "mb-h610", name: "Плата LGA1700 H610 DDR4", category: "mobo", basePrice: 2000, newPrice: 2900, socket: "LGA1700", ramType: "DDR4", match: [r("\\bh610")] },
  { id: "mb-b660", name: "Плата LGA1700 B660 DDR4", category: "mobo", basePrice: 2900, socket: "LGA1700", ramType: "DDR4", match: [r("\\bb660")] },
  { id: "mb-b760", name: "Плата LGA1700 B760 DDR4", category: "mobo", basePrice: 3300, newPrice: 4200, socket: "LGA1700", ramType: "DDR4", match: [r("\\bb760")] },
  { id: "mb-h410", name: "Плата LGA1200 H410", category: "mobo", basePrice: 1300, socket: "LGA1200", ramType: "DDR4", match: [r("\\bh410")] },
  { id: "mb-b460", name: "Плата LGA1200 B460", category: "mobo", basePrice: 1600, socket: "LGA1200", ramType: "DDR4", match: [r("\\bb460")] },

  // ── RAM ─────────────────────────────────────────────
  { id: "ram-16-ddr4", name: "16 GB DDR4 3200", category: "ram", basePrice: 1050, newPrice: 1500, ramType: "DDR4", ramGb: 16, match: [r("16\\s*gb.*ddr4"), r("ddr4.*16\\s*gb"), r("ddr4.*2\\s*[x×]\\s*8")] },
  { id: "ram-32-ddr4", name: "32 GB DDR4 3200", category: "ram", basePrice: 1900, newPrice: 2700, ramType: "DDR4", ramGb: 32, match: [r("32\\s*gb.*ddr4"), r("ddr4.*32\\s*gb"), r("ddr4.*2\\s*[x×]\\s*16")] },
  { id: "ram-16-ddr5", name: "16 GB DDR5 5600", category: "ram", basePrice: 1700, newPrice: 2300, ramType: "DDR5", ramGb: 16, match: [r("16\\s*gb.*ddr5"), r("ddr5.*16\\s*gb"), r("ddr5.*2\\s*[x×]\\s*8")] },
  { id: "ram-32-ddr5", name: "32 GB DDR5 6000", category: "ram", basePrice: 3300, newPrice: 4300, ramType: "DDR5", ramGb: 32, match: [r("32\\s*gb.*ddr5"), r("ddr5.*32\\s*gb"), r("ddr5.*2\\s*[x×]\\s*16")] },

  // ── SSD ─────────────────────────────────────────────
  { id: "ssd-nvme-512", name: "NVMe SSD 512 GB", category: "ssd", basePrice: 900, newPrice: 1300, capacityGb: 512, match: [r("nvme.*(512|500)\\s*gb"), r("(512|500)\\s*gb.*nvme")] },
  { id: "ssd-nvme-1tb", name: "NVMe SSD 1 TB", category: "ssd", basePrice: 1700, newPrice: 2300, capacityGb: 1000, match: [r("nvme.*1\\s*tb"), r("1\\s*tb.*nvme")] },
  { id: "ssd-sata-1tb", name: "SATA SSD 1 TB", category: "ssd", basePrice: 1500, newPrice: 2100, capacityGb: 1000, match: [r("sata.*1\\s*tb"), r("1\\s*tb.*sata")] },
  { id: "ssd-nvme-2tb", name: "NVMe SSD 2 TB", category: "ssd", basePrice: 3300, newPrice: 4300, capacityGb: 2000, match: [r("nvme.*2\\s*tb"), r("2\\s*tb.*nvme")] },

  // ── PSU ─────────────────────────────────────────────
  { id: "psu-450", name: "Блок живлення 450 W Bronze", category: "psu", basePrice: 900, newPrice: 1400, watts: 450, match: [r("\\b450\\s*w")] },
  { id: "psu-550", name: "Блок живлення 550 W Bronze", category: "psu", basePrice: 1350, newPrice: 1900, watts: 550, match: [r("\\b550\\s*w")] },
  { id: "psu-650", name: "Блок живлення 650 W Bronze", category: "psu", basePrice: 1700, newPrice: 2400, watts: 650, match: [r("\\b650\\s*w")] },
  { id: "psu-750", name: "Блок живлення 750 W Gold", category: "psu", basePrice: 2600, newPrice: 3500, watts: 750, match: [r("\\b750\\s*w")] },
];

export const MODEL_BY_ID = new Map(MODELS.map((m) => [m.id, m]));
export const getModel = (id: string | null | undefined) => (id ? MODEL_BY_ID.get(id) : undefined);
export const categoryOf = (id: Category) => CATEGORIES.find((c) => c.id === id)!;

export const REGIONS: { id: string; name: string; city: string }[] = [
  { id: "kyiv", name: "Київ", city: "Київ" },
  { id: "vinnytska", name: "Вінницька", city: "Вінниця" },
  { id: "volynska", name: "Волинська", city: "Луцьк" },
  { id: "dnipropetrovska", name: "Дніпропетровська", city: "Дніпро" },
  { id: "zhytomyrska", name: "Житомирська", city: "Житомир" },
  { id: "zakarpatska", name: "Закарпатська", city: "Ужгород" },
  { id: "zaporizka", name: "Запорізька", city: "Запоріжжя" },
  { id: "ivano-frankivska", name: "Івано-Франківська", city: "Івано-Франківськ" },
  { id: "kyivska", name: "Київська", city: "Біла Церква" },
  { id: "kirovohradska", name: "Кіровоградська", city: "Кропивницький" },
  { id: "lvivska", name: "Львівська", city: "Львів" },
  { id: "mykolaivska", name: "Миколаївська", city: "Миколаїв" },
  { id: "odeska", name: "Одеська", city: "Одеса" },
  { id: "poltavska", name: "Полтавська", city: "Полтава" },
  { id: "rivnenska", name: "Рівненська", city: "Рівне" },
  { id: "sumska", name: "Сумська", city: "Суми" },
  { id: "ternopilska", name: "Тернопільська", city: "Тернопіль" },
  { id: "kharkivska", name: "Харківська", city: "Харків" },
  { id: "khersonska", name: "Херсонська", city: "Херсон" },
  { id: "khmelnytska", name: "Хмельницька", city: "Хмельницький" },
  { id: "cherkaska", name: "Черкаська", city: "Черкаси" },
  { id: "chernivetska", name: "Чернівецька", city: "Чернівці" },
  { id: "chernihivska", name: "Чернігівська", city: "Чернігів" },
];
export const REGION_IDS = new Set(REGIONS.map((x) => x.id));
export const regionName = (id: string) => (id === "all" ? "Вся Україна" : REGIONS.find((x) => x.id === id)?.name ?? id);
