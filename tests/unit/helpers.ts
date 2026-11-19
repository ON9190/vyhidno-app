import { openDb, setDb } from "@/lib/db";
import { createUser } from "@/lib/auth";

export function freshDb() {
  const d = openDb(":memory:");
  setDb(d);
  return d;
}

export async function makeUser(email = `u${Math.random().toString(36).slice(2)}@test.ua`, pro = false) {
  const u = (await createUser(email, "correct horse battery", "all"))!;
  if (pro) {
    const { db } = await import("@/lib/db");
    db().prepare("UPDATE users SET pro_until = ? WHERE id = ?").run(Date.now() + 86_400_000 * 30, u.id);
    u.pro_until = Date.now() + 86_400_000 * 30;
  }
  return u;
}
