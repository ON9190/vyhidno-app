"use client";
import { REGIONS } from "@/lib/catalog";

/** Вибір регіону у формі фільтрів: застосовується одразу (без JS — кнопкою пошуку/Enter). */
export function RegionSelect({ value }: { value: string }) {
  return (
    <label className="field">
      <span className="sr-only">Регіон</span>
      <select className="select" name="region" defaultValue={value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="all">Вся Україна</option>
        {REGIONS.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
}
