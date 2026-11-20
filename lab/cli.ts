import fs from "node:fs";
import path from "node:path";
import { createHttp } from "./http";
import { BUILTIN_API_HOSTS, DENY, NEEDS_PERMISSION, REVIEW_AFTER_DAYS, hostDecision, loadAllowlist } from "./policy";
import { byId, CONNECTORS } from "./registry";
import { finishRun, openLabDb, report, saveListings, startRun, stateStore } from "./store";

const ALLOW_FILE = path.join(process.cwd(), "lab", "allowlist.json");

function loadEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  const file = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

function parse(argv: string[]) {
  const args: Record<string, string> = {};
  const rest: string[] = [];
  for (const a of argv) {
    const m = a.match(/^--([a-zA-Z0-9_-]+)(?:=(.*))?$/);
    if (m) args[m[1]] = m[2] ?? "true";
    else rest.push(a);
  }
  return { args, rest };
}

const BASIS_UA: Record<string, string> = {
  "user-supplied": "дані дає користувач",
  "official-api": "офіційний API",
  "owner-permission": "з дозволу власника",
  "published-feed": "стрічка сайту",
  "gated-public-web": "публічна сторінка за воротами",
};

function help() {
  console.log(`Лабораторія збору оголошень (окрема від застосунку, локально).

  npm run lab -- list                         конектори, підстава, чи є ключі
  npm run lab -- policy                       правила допуску й чорний список
  npm run lab -- check-url <url>              чи дозволила б політика запит (без запиту)
  npm run lab -- run <id> [--параметри] [--dry]   запустити конектор (--dry: нічого не зберігати)
  npm run lab -- report                       що зібрано, ринкові медіани, останні запуски

Приклад без мережі: npm run lab -- run manual --file=lab/samples/ads.txt`);
}

async function main() {
  const { args, rest } = parse(process.argv.slice(2));
  const [cmd, a1] = rest;
  const env = loadEnv();
  const allow = loadAllowlist(ALLOW_FILE);

  if (!cmd || cmd === "help") return help();

  if (cmd === "list") {
    for (const c of CONNECTORS) {
      const missing = c.env.filter((k) => !env[k]);
      const st = c.env.length === 0 ? "готовий" : missing.length ? `немає ключів: ${missing.join(", ")}` : "ключі є";
      console.log(`${c.id.padEnd(9)} ${BASIS_UA[c.basis].padEnd(32)} доступ: ${c.access.padEnd(9)} ${st}\n          ${c.name}\n          ${c.note}\n`);
    }
    return;
  }

  if (cmd === "policy") {
    console.log("Заборонено назавжди (запис в allowlist не діє):");
    DENY.forEach((d) => console.log(`  - ${d.re.source}: ${d.reason}`));
    console.log("\nТільки з письмовим дозволом (поле permission у allowlist):");
    NEEDS_PERMISSION.forEach((d) => console.log(`  - ${d.re.source}: ${d.reason}`));
    console.log(`\nОфіційні API-хости: ${[...BUILTIN_API_HOSTS].join(", ")}`);
    console.log(`\nУ allowlist зараз: ${allow.entries.length} записів${allow.error ? ` (ПОМИЛКА: ${allow.error})` : ""}. Запис діє ${REVIEW_AFTER_DAYS} днів, потім правила треба перечитати.`);
    allow.entries.forEach((e) => console.log(`  - ${e.host} (перевірено ${e.tosCheckedAt}, ${e.tosUrl})`));
    console.log("\nЗавжди: чесний User-Agent, жодних cookie/входу/обходу капчі, robots.txt, пауза між запитами, лише мінімум полів.");
    return;
  }

  if (cmd === "check-url") {
    if (!a1) throw new Error("вкажіть url");
    const u = new URL(a1);
    const d = hostDecision(u.hostname, "web", allow.entries);
    console.log(d.ok ? `✓ ${u.hostname}: політика дозволяє (robots.txt перевіряється під час запиту)` : `✗ ${u.hostname}: ${d.reason}`);
    return;
  }

  if (cmd === "report") {
    const r = report(openLabDb());
    console.log("Джерела:");
    r.bySource.forEach((s) => console.log(`  ${s.source.padEnd(30)} ${String(s.n).padStart(5)} шт., розпізнано моделей: ${s.recognized}, з доставкою в Україну: ${s.ships ?? 0}`));
    console.log("\nМедіани (за моделлю й валютою, перші 15):");
    r.medians.slice(0, 15).forEach((m) => console.log(`  ${m.model.padEnd(18)} ${m.currency} ${String(m.median).padStart(8)}  (n=${m.n})`));
    console.log("\nОстанні запуски:");
    r.runs.forEach((x) => console.log(`  #${x.id} ${x.connector} ${new Date(Number(x.started_at)).toLocaleString("uk-UA")} отримано ${x.fetched}, нових ${x.inserted}${x.error ? ` ПОМИЛКА: ${x.error}` : ""}`));
    return;
  }

  if (cmd === "run") {
    const c = a1 ? byId(a1) : undefined;
    if (!c) throw new Error(`невідомий конектор. Доступні: ${CONNECTORS.map((x) => x.id).join(", ")}`);
    const missing = c.env.filter((k) => !env[k]);
    if (missing.length) throw new Error(`потрібні ключі в .env.local: ${missing.join(", ")}\n${c.note}`);
    if (allow.error) throw new Error(allow.error);
    const dry = args.dry === "true";
    delete args.dry;
    const db = openLabDb();
    const mem = new Map<string, string>();
    const runId = dry ? 0 : startRun(db, c.id, c.basis, JSON.stringify(args));
    const http = createHttp({ allow: allow.entries });
    try {
      const rows = await c.run({
        http,
        env,
        args,
        now: Date.now(),
        log: (m) => console.log("  ·", m),
        state: dry ? { get: (k) => mem.get(k), set: (k, v) => void mem.set(k, v) } : stateStore(db),
      });
      const inserted = dry ? 0 : saveListings(db, rows);
      if (!dry) finishRun(db, runId, rows.length, inserted, null);
      const rec = rows.filter((r) => r.modelId).length;
      console.log(`\n${c.id}: отримано ${rows.length}, розпізнано моделей ${rec}${dry ? " (--dry, нічого не збережено)" : `, нових у базі ${inserted}`}`);
      rows.slice(0, 5).forEach((r) => console.log(`  ${(r.modelId ?? "—").padEnd(16)} ${String(r.price).padStart(8)} ${r.currency}  ${r.title.slice(0, 70)}`));
    } catch (e) {
      if (!dry) finishRun(db, runId, 0, 0, (e as Error).message);
      throw e;
    }
    return;
  }

  help();
}

main().catch((e) => {
  console.error("Помилка:", (e as Error).message);
  process.exit(1);
});
