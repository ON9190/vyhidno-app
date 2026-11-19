import Link from "next/link";
import type { Metadata } from "next";
import { CATEGORIES, MODELS } from "@/lib/catalog";
import { marketMedian } from "@/lib/listings";
import { uah } from "@/lib/format";

export const metadata: Metadata = {
  title: "Ціни на б/у комп'ютерні деталі сьогодні",
  description: "Актуальні ринкові ціни на б/у відеокарти, процесори, пам'ять і накопичувачі в Україні. Медіана за 30 днів і графік.",
  alternates: { canonical: "/ceny" },
};

export default function PricesIndex() {
  return (
    <>
      <div className="page-head">
        <h1>Ціни на деталі сьогодні</h1>
        <p>Медіана цін б/у деталей за останні 30 днів. Оберіть модель, щоб побачити графік і свіжі знахідки.</p>
      </div>
      <div className="stack">
        {CATEGORIES.map((c) => (
          <section key={c.id} className="stack-sm" aria-labelledby={`cat-${c.id}`}>
            <h2 id={`cat-${c.id}`} className="h2">
              {c.name}
            </h2>
            <div className="models-grid">
              {MODELS.filter((m) => m.category === c.id).map((m) => {
                const med = marketMedian(m.id, "used").median;
                return (
                  <Link key={m.id} href={`/ceny/${m.id}`} className="model-link">
                    <span className="h3">{m.name}</span>
                    <span className="num muted small">{uah(med)}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
