import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { LabListing } from "./types";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lab_listings (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  price REAL NOT NULL,
  currency TEXT NOT NULL,
  condition TEXT NOT NULL,
  location TEXT,
  ships_to_ua INTEGER,
  url TEXT,
  posted_at INTEGER,
  model_id TEXT,
  first_seen INTEGER NOT NULL,
  UNIQUE(source, source_id)
);
CREATE TABLE IF NOT EXISTS lab_runs (
  id INTEGER PRIMARY KEY,
  connector TEXT NOT NULL,
  basis TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  fetched INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  args TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS lab_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export type LabDb = DatabaseSync;

/** Окрема база лабораторії; з основною базою застосунку нічого спільного. */
export function openLabDb(file = process.env.LAB_DB || path.join(process.cwd(), "lab", "data", "lab.db")): LabDb {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

export function saveListings(db: LabDb, rows: LabListing[], now = Date.now()): number {
  const st = db.prepare(
    `INSERT OR IGNORE INTO lab_listings (source, source_id, title, price, currency, condition, location, ships_to_ua, url, posted_at, model_id, first_seen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  let inserted = 0;
  db.exec("BEGIN");
  try {
    for (const r of rows) {
      const info = st.run(r.source, r.sourceId, r.title, r.price, r.currency, r.condition, r.location, r.shipsToUA == null ? null : r.shipsToUA ? 1 : 0, r.url, r.postedAt, r.modelId, now);
      inserted += Number(info.changes);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return inserted;
}

export function startRun(db: LabDb, connector: string, basis: string, args: string, now = Date.now()): number {
  return Number(db.prepare("INSERT INTO lab_runs (connector, basis, started_at, args) VALUES (?, ?, ?, ?)").run(connector, basis, now, args).lastInsertRowid);
}
export function finishRun(db: LabDb, id: number, fetched: number, inserted: number, error: string | null, now = Date.now()) {
  db.prepare("UPDATE lab_runs SET finished_at = ?, fetched = ?, inserted = ?, error = ? WHERE id = ?").run(now, fetched, inserted, error, id);
}

export const stateStore = (db: LabDb) => ({
  get: (k: string) => (db.prepare("SELECT value FROM lab_state WHERE key = ?").get(k) as { value: string } | undefined)?.value,
  set: (k: string, v: string) => void db.prepare("INSERT INTO lab_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v),
});

export function report(db: LabDb) {
  const bySource = db
    .prepare("SELECT source, COUNT(*) n, SUM(model_id IS NOT NULL) recognized, SUM(ships_to_ua = 1) ships FROM lab_listings GROUP BY source ORDER BY n DESC")
    .all() as { source: string; n: number; recognized: number; ships: number }[];
  const rows = db.prepare("SELECT model_id, currency, price FROM lab_listings WHERE model_id IS NOT NULL").all() as { model_id: string; currency: string; price: number }[];
  const groups = new Map<string, number[]>();
  for (const r of rows) groups.set(`${r.model_id}|${r.currency}`, [...(groups.get(`${r.model_id}|${r.currency}`) ?? []), r.price]);
  const medians = [...groups.entries()]
    .map(([k, v]) => {
      const s = v.sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      const [model, currency] = k.split("|");
      return { model, currency, n: s.length, median: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2 };
    })
    .sort((a, b) => b.n - a.n);
  const runs = db.prepare("SELECT * FROM lab_runs ORDER BY id DESC LIMIT 10").all() as unknown as Record<string, unknown>[];
  return { bySource, medians, runs };
}
