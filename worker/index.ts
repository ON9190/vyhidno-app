/**
 * Фоновий воркер: збирає нові оголошення, оцінює їх і доставляє сповіщення.
 * Запускається окремим процесом поруч із вебсервером: `npm run worker`.
 */
import { runSource } from "../src/lib/ingest";
import { deliverDue } from "../src/lib/notify";
import { demoSource } from "../src/lib/sources/demo";
import type { Source } from "../src/lib/sources/types";

const INTERVAL = Math.max(15, Number(process.env.WORKER_INTERVAL_SEC || 60)) * 1000;

function sources(): Source[] {
  const enabled = (process.env.SOURCES || "demo").split(",").map((s) => s.trim());
  const list: Source[] = [];
  if (enabled.includes("demo")) list.push(demoSource());
  // Реальні джерела підключаються тут після перевірки умов використання майданчиків.
  return list;
}

const srcs = sources();
let stopping = false;

async function tick() {
  const started = Date.now();
  for (const s of srcs) {
    try {
      const r = await runSource(s, Date.now());
      if (r.inserted) console.log(`[${new Date().toISOString()}] ${s.id}: +${r.inserted} оголошень, знахідок ${r.deals}`);
    } catch (e) {
      console.error(`[${s.id}] помилка збору:`, e instanceof Error ? e.message : e);
    }
  }
  try {
    const d = await deliverDue(Date.now());
    if (d.delivered) console.log(`сповіщень: ${d.delivered}, push: ${d.pushed}`);
  } catch (e) {
    console.error("помилка доставки:", e instanceof Error ? e.message : e);
  }
  if (!stopping) setTimeout(tick, Math.max(1000, INTERVAL - (Date.now() - started)));
}

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => ((stopping = true), process.exit(0)));
console.log(`Воркер запущено: джерела [${srcs.map((s) => s.id).join(", ")}], інтервал ${INTERVAL / 1000} с`);
tick();
