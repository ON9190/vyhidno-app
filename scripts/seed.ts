/**
 * Наповнює базу демо-історією цін за 90 днів і поточними оголошеннями.
 *   npm run seed            — лише якщо база порожня
 *   npm run seed -- --force — очистити оголошення і згенерувати заново
 */
import { db, now, DAY, HOUR } from "../src/lib/db";
import { MODELS } from "../src/lib/catalog";
import { ingestRaw } from "../src/lib/ingest";
import { makeListing, rng, trendAt } from "../src/lib/sources/demo";

const force = process.argv.includes("--force");
const count = (db().prepare("SELECT COUNT(*) n FROM listings").get() as { n: number }).n;
if (count && !force) {
  console.log(`База вже має ${count} оголошень — пропускаю (додайте --force).`);
  process.exit(0);
}
if (force) db().exec("DELETE FROM notifications; DELETE FROM listings;");

const rand = rng(20261118);
const end = now();
const DAYS = 90;
let total = 0;
for (let d = DAYS; d >= 0; d--) {
  const dayStart = end - d * DAY;
  const batch = [];
  for (const m of MODELS) {
    const perDay = m.category === "gpu" ? 3.2 : m.category === "cpu" ? 2.2 : 1.4;
    const n = Math.floor(perDay * (0.6 + rand() * 0.8) + rand());
    for (let i = 0; i < n; i++) {
      const at = dayStart + Math.floor(rand() * DAY) - DAY;
      if (at > end) continue;
      batch.push(makeListing(m, at, rand, trendAt(d)));
    }
  }
  batch.sort((a, b) => a.postedAt - b.postedAt);
  total += ingestRaw("demo", batch, dayStart).inserted;
}

// Старі оголошення «продані»; знахідки розбирають швидко, звичайні — повільніше.
const rows = db().prepare("SELECT id, flag, posted_at FROM listings").all() as { id: number; flag: string; posted_at: number }[];
const gone = db().prepare("UPDATE listings SET gone_at = ? WHERE id = ?");
db().transaction(() => {
  for (const r of rows) {
    const recent = end - r.posted_at < 3 * DAY;
    const life = r.flag === "deal" ? (recent ? 12 + rand() * 96 : 2 + rand() * 30) * HOUR : (1 + rand() * 9) * DAY;
    if (r.posted_at + life < end) gone.run(r.posted_at + life, r.id);
  }
})();

const active = (db().prepare("SELECT COUNT(*) n FROM listings WHERE gone_at IS NULL").get() as { n: number }).n;
const deals = (db().prepare("SELECT COUNT(*) n FROM listings WHERE gone_at IS NULL AND flag = 'deal'").get() as { n: number }).n;
console.log(`Згенеровано ${total} оголошень за ${DAYS} днів. Активних: ${active}, з них знахідок: ${deals}.`);
