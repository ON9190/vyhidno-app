import { uah } from "@/lib/format";

/** Серверний SVG-графік денних медіан. Без JS, без inline-стилів (сумісно з CSP). */
export function PriceChart({ points, mark, label }: { points: { day: number; median: number }[]; mark?: { day: number; price: number }; label: string }) {
  if (points.length < 2) return <p className="muted small">Недостатньо даних для графіка.</p>;
  const W = 440,
    H = 200,
    L = 44,
    R = 10,
    T = 12,
    B = 26;
  const xs = points.map((p) => p.day);
  const vals = points.map((p) => p.median).concat(mark ? [mark.price] : []);
  let min = Math.min(...vals),
    max = Math.max(...vals);
  const pad = Math.max(200, (max - min) * 0.15);
  min = Math.max(0, min - pad);
  max = max + pad;
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs, mark?.day ?? 0);
  const sx = (d: number) => L + ((d - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const sy = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${sx(p.day).toFixed(1)},${sy(p.median).toFixed(1)}`).join(" ");
  const area = `${line} L${sx(points[points.length - 1].day).toFixed(1)},${H - B} L${sx(points[0].day).toFixed(1)},${H - B} Z`;
  const ticks = [0, 0.5, 1].map((k) => min + (max - min) * k);
  const fmtDay = (d: number) => new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "short" }).format(new Date(d));
  const last = points[points.length - 1];

  return (
    <figure className="stack-sm" aria-label={label}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}. Остання медіана ${uah(last.median)}.`}>
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--chart-line)" }} stopOpacity="0.14" />
            <stop offset="1" style={{ stopColor: "var(--chart-line)" }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} />
            <text x={L - 8} y={sy(t) + 4} textAnchor="end">
              {Math.round(t / 100) / 10}k
            </text>
          </g>
        ))}
        <path className="area" d={area} />
        <path className="line" d={line} />
        <text x={L} y={H - 8}>
          {fmtDay(x0)}
        </text>
        <text x={W - R} y={H - 8} textAnchor="end">
          {fmtDay(x1)}
        </text>
        {mark ? <circle className="mark" cx={sx(mark.day)} cy={sy(mark.price)} r="6" /> : null}
      </svg>
      {mark ? (
        <figcaption className="tiny muted legend">
          <span className="lg-item">
            <span className="lg-dot" aria-hidden="true" /> це оголошення
          </span>
          <span className="lg-item">
            <span className="lg-line" aria-hidden="true" /> медіана ринку за 7 днів
          </span>
        </figcaption>
      ) : (
        <figcaption className="tiny muted">Медіана ринку, згладжено за 7 днів</figcaption>
      )}
    </figure>
  );
}

/** Маленька лінія тренду для плиток цін (декоративна, значення — у тексті поруч). */
export function Sparkline({ points }: { points: { day: number; median: number }[] }) {
  if (points.length < 2) return null;
  const W = 240,
    H = 48;
  const v = points.map((p) => p.median);
  const min = Math.min(...v),
    max = Math.max(...v),
    span = Math.max(1, max - min);
  const d = points.map((p, i) => `${i ? "L" : "M"}${((i / (points.length - 1)) * W).toFixed(1)},${(4 + (1 - (p.median - min) / span) * (H - 8)).toFixed(1)}`).join(" ");
  const down = v[v.length - 1] < v[0];
  return (
    <svg className={`spark ${down ? "down" : "up"}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={`${d} L${W},${H} L0,${H} Z`} className="spark-area" />
      <path d={d} className="spark-line" />
    </svg>
  );
}
