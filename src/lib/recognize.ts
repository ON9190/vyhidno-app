import { MODELS, type Model } from "./catalog";

/** Нормалізація заголовка: регістр, кириличні двійники латиниці, роздільники. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/(\d)\s*гб/g, "$1 gb") // "12 гб" → "12 gb"
    .replace(/(\d)\s*тб/g, "$1 tb")
    .replace(/(\d)\s*вт/g, "$1w")
    .replace(/(\d)\s*w\b/g, "$1w")
    .replace(/(\d)\s*(gb|tb)/g, "$1 $2")
    .replace(/ртх/g, "rtx")
    .replace(/[_|/,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Визначає модель за заголовком оголошення. Для кожної моделі шукаємо
 * найдовший збіг; перемагає модель з найдовшим збігом. Якщо дві моделі
 * мають однаково довгий збіг — результат неоднозначний (null), щоб не
 * показувати хибну «знахідку».
 */
export function recognize(title: string): Model | null {
  const t = normalizeTitle(title);
  let best: { model: Model; len: number } | null = null;
  let tie = false;
  for (const m of MODELS) {
    if (m.exclude?.some((re) => re.test(t))) continue;
    let len = 0;
    for (const re of m.match) {
      const hit = t.match(re);
      if (hit && hit[0].length > len) len = hit[0].length;
    }
    if (!len) continue;
    if (!best || len > best.len) {
      best = { model: m, len };
      tie = false;
    } else if (len === best.len && best.model.id !== m.id) {
      tie = true;
    }
  }
  return best && !tie ? best.model : null;
}
