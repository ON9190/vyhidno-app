/**
 * Джерело оголошень. Щоб підключити реальний майданчик, реалізуйте цей
 * інтерфейс (після перевірки умов використання майданчика!) і зареєструйте
 * його в sources/index.ts.
 */
export interface RawListing {
  sourceId: string;
  title: string;
  price: number;
  condition: "used" | "new";
  region: string; // id з REGIONS
  city: string;
  sellerSince: number | null;
  sellerListings: number | null;
  url: string | null;
  postedAt: number;
}

export interface Source {
  id: string;
  /** Нові оголошення з моменту останнього виклику. */
  fetchNew(at: number): Promise<RawListing[]>;
  /** Id оголошень, які зникли (продані / зняті). */
  fetchGone?(activeIds: string[], at: number): Promise<string[]>;
}
