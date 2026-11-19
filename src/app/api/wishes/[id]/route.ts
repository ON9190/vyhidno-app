import type { NextRequest } from "next/server";
import { deleteWish } from "@/lib/wishes";
import { jsonError, jsonOk } from "@/lib/security";
import { guard } from "@/lib/route";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(req);
  if (g.res) return g.res;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return jsonError(400, "bad_id", "Некоректний запит.");
  // однакова відповідь для «немає» і «чуже» — не розкриваємо чужі id
  if (!deleteWish(g.user!.id, id)) return jsonError(404, "not_found", "Бажання не знайдено.");
  return jsonOk({ ok: true });
}
