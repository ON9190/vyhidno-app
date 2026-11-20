/**
 * Лабораторія збору оголошень. ОКРЕМО від застосунку: нічого з lab/ не імпортується в src/ чи worker/,
 * база інша (lab/data/lab.db). Мета: випробувати, звідки можна брати дані ЧИСТО, і не більше.
 */

/** На якій підставі ми отримуємо дані. Від цього залежить ризик. */
export type Basis =
  | "user-supplied" //     дані дає сам користувач (файл, вставлений текст): ризику немає
  | "official-api" //      офіційний API з ключем за правилами власника
  | "owner-permission" //  власник джерела сам дав доступ (бот, доданий адміном каналу)
  | "published-feed" //    стрічка, яку сайт публікує для споживання (RSS/Atom), з перевіреними правилами
  | "gated-public-web"; // публічна сторінка: лише із записом про перевірені правила, robots.txt і лімітами

export type Condition = "used" | "new" | "unknown";

/** Мінімум полів. Фото, описи, імена й контакти продавців НЕ зберігаємо принципово. */
export interface LabListing {
  source: string;
  sourceId: string;
  title: string;
  price: number;
  currency: string;
  condition: Condition;
  location: string | null;
  shipsToUA: boolean | null;
  url: string | null;
  postedAt: number | null;
  modelId: string | null;
}

export type Mode = "api" | "web";
export interface HttpOpts {
  mode: Mode;
  headers?: Record<string, string>;
}
export interface HttpResult {
  status: number;
  text: string;
}
export interface Http {
  get(url: string, opts: HttpOpts): Promise<HttpResult>;
  post(url: string, body: string, opts: HttpOpts): Promise<HttpResult>;
}

export interface RunContext {
  http: Http;
  env: Record<string, string | undefined>;
  args: Record<string, string>;
  now: number;
  log(msg: string): void;
  state: { get(key: string): string | undefined; set(key: string, value: string): void };
}

export interface Connector {
  id: string;
  name: string;
  basis: Basis;
  /** none: без реєстрації; free-key: безкоштовний ключ; agreement: потрібна домовленість */
  access: "none" | "free-key" | "agreement";
  env: string[];
  note: string;
  run(ctx: RunContext): Promise<LabListing[]>;
}
