import { DatabaseSync, type StatementSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

/**
 * Єдине з'єднання з SQLite на процес. Використовується SQLite, вбудований у Node.js
 * (node:sqlite) — без нативних залежностей і компіляції. WAL-режим дозволяє
 * вебсерверу й воркеру читати/писати одночасно. Усі запити — лише через prepared statements.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw_hash TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'all',
  pro_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  model_id TEXT,
  title TEXT NOT NULL,
  price INTEGER NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('used','new')),
  region TEXT NOT NULL,
  city TEXT NOT NULL,
  seller_since INTEGER,
  seller_listings INTEGER,
  url TEXT,
  posted_at INTEGER NOT NULL,
  gone_at INTEGER,
  median_at_post INTEGER,
  discount_pct REAL,
  flag TEXT NOT NULL DEFAULT 'unknown' CHECK (flag IN ('deal','normal','high','suspicious','unknown')),
  UNIQUE(source, source_id)
);
CREATE INDEX IF NOT EXISTS listings_model_time ON listings(model_id, condition, posted_at);
CREATE INDEX IF NOT EXISTS listings_active ON listings(gone_at, flag, posted_at);

CREATE TABLE IF NOT EXISTS wishes (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  model_id TEXT NOT NULL,
  max_price INTEGER NOT NULL,
  condition TEXT NOT NULL DEFAULT 'any' CHECK (condition IN ('any','used','new')),
  region TEXT NOT NULL DEFAULT 'all',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS wishes_user ON wishes(user_id);
CREATE INDEX IF NOT EXISTS wishes_model ON wishes(model_id);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  wish_id INTEGER REFERENCES wishes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  deliver_after INTEGER NOT NULL,
  delivered_at INTEGER,
  pushed INTEGER NOT NULL DEFAULT 0,
  read_at INTEGER,
  UNIQUE(user_id, listing_id)
);
CREATE INDEX IF NOT EXISTS notif_due ON notifications(delivered_at, deliver_after);
CREATE INDEX IF NOT EXISTS notif_user ON notifications(user_id, delivered_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS builds (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  input TEXT NOT NULL,
  result TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS builds_user ON builds(user_id, created_at);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  invoice_id TEXT NOT NULL UNIQUE,
  period TEXT NOT NULL CHECK (period IN ('month','year')),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_log (
  id INTEGER PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
`;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Params = unknown[];
export interface Stmt {
  run(...params: Params): { changes: number; lastInsertRowid: number | bigint };
  get(...params: Params): any;
  all(...params: Params): any[];
}
export interface Db {
  prepare(sql: string): Stmt;
  exec(sql: string): void;
  /** Обгортає функцію в транзакцію (BEGIN/COMMIT, ROLLBACK при помилці). */
  transaction<T>(fn: () => T): () => T;
  close(): void;
}

/** Імена параметрів (@name, :name, $name), що є в запиті. */
function paramNames(sql: string): Set<string> {
  const out = new Set<string>();
  for (const m of sql.matchAll(/[@:$]([A-Za-z_][A-Za-z0-9_]*)/g)) out.add(m[1]);
  return out;
}

const norm = (v: unknown) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v);

function wrapStmt(st: StatementSync, names: Set<string>): Stmt {
  // Іменовані параметри: передаємо лише ті ключі, що є в запиті; undefined → NULL.
  const args = (params: Params): any[] => {
    if (params.length === 1 && params[0] && typeof params[0] === "object" && !Array.isArray(params[0]) && !(params[0] instanceof Uint8Array)) {
      const src = params[0] as Record<string, unknown>;
      const obj: Record<string, unknown> = {};
      for (const k of names) obj[k] = norm(src[k]);
      return [obj];
    }
    return params.map(norm);
  };
  return {
    run: (...p) => st.run(...args(p)) as { changes: number; lastInsertRowid: number | bigint },
    get: (...p) => st.get(...args(p)),
    all: (...p) => st.all(...args(p)),
  };
}

function wrap(raw: DatabaseSync): Db {
  const cache = new Map<string, Stmt>();
  let depth = 0;
  return {
    prepare(sql) {
      let s = cache.get(sql);
      if (!s) {
        s = wrapStmt(raw.prepare(sql), paramNames(sql));
        if (cache.size < 500) cache.set(sql, s);
      }
      return s;
    },
    exec: (sql) => raw.exec(sql),
    transaction(fn) {
      return () => {
        if (depth > 0) return fn(); // вкладені виклики — в межах зовнішньої транзакції
        raw.exec("BEGIN IMMEDIATE");
        depth++;
        try {
          const r = fn();
          raw.exec("COMMIT");
          return r;
        } catch (e) {
          raw.exec("ROLLBACK");
          throw e;
        } finally {
          depth--;
        }
      };
    },
    close: () => raw.close(),
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __vyhidnoDb: Db | undefined;
}

export function dbPath(): string {
  return process.env.DATABASE_PATH || path.join(process.cwd(), "data", "vyhidno.db");
}

export function openDb(file = dbPath()): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  raw.exec(SCHEMA);
  // Міграції для вже наявних баз: додаємо колонки, яких ще немає
  const cols = new Set((raw.prepare("PRAGMA table_info(listings)").all() as { name: string }[]).map((c) => c.name));
  if (!cols.has("hidden_at")) raw.exec("ALTER TABLE listings ADD COLUMN hidden_at INTEGER");
  return wrap(raw);
}

export function db(): Db {
  if (!globalThis.__vyhidnoDb) globalThis.__vyhidnoDb = openDb();
  return globalThis.__vyhidnoDb;
}

/** Для тестів: підмінити з'єднання (наприклад, на :memory:). */
export function setDb(instance: Db) {
  globalThis.__vyhidnoDb = instance;
}

export const now = () => Date.now();
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
