import Link from "next/link";
import { getModel, categoryOf } from "@/lib/catalog";
import { uah, ago } from "@/lib/format";
import type { Listing } from "@/lib/listings";

export function Thumb({ modelId, size }: { modelId: string | null; size?: "sm" }) {
  const m = getModel(modelId);
  const cat = m?.category ?? "gpu";
  return (
    <div className={`thumb ${cat}`} aria-hidden="true" data-size={size}>
      {categoryOf(cat).short}
    </div>
  );
}

export function DealTag({ l }: { l: Pick<Listing, "flag" | "discount_pct" | "median_at_post" | "price"> }) {
  if (l.flag === "suspicious")
    return <span className="pill amber">−{Math.round(l.discount_pct ?? 0)}% · перевірте продавця</span>;
  if (l.flag === "deal" && l.median_at_post)
    return (
      <span className="pill">
        −{Math.round(l.discount_pct ?? 0)}% · {uah(l.median_at_post - l.price)}
      </span>
    );
  if (l.flag === "high") return <span className="pill red">дорожче ринку</span>;
  if (l.flag === "normal") return <span className="pill grey">ринкова ціна</span>;
  return <span className="pill grey">мало даних</span>;
}

export function DealCard({ l, at }: { l: Listing; at: number }) {
  const m = getModel(l.model_id);
  return (
    <article className="deal" data-testid="deal-card">
      <Thumb modelId={l.model_id} />
      <div>
        <h2 className="name">
          <Link href={`/l/${l.id}`} className="deal-link">
            {m?.name ?? l.title}
          </Link>
        </h2>
        <p className="title">{l.title}</p>
        <div className="price-line">
          <span className="price num">{uah(l.price)}</span>
          {l.median_at_post ? <span className="market num">ринок {uah(l.median_at_post)}</span> : null}
        </div>
        <div className="foot">
          <DealTag l={l} />
          <span className="meta">
            {l.city} · {ago(l.posted_at, at)}
          </span>
        </div>
      </div>
    </article>
  );
}
