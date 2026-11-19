"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { api, ApiError } from "./api";
import { Icon } from "./Icon";

interface Part {
  category: string;
  label: string;
  model: { id: string; name: string };
  listing: { id: number; price: number; city: string; condition: "used" | "new" };
}
interface Result {
  status: "ok" | "over_budget" | "impossible";
  parts: Part[];
  total: number;
  fpsLow: number;
  fpsHigh: number;
  newPriceEstimate: number;
  note?: string;
}

const fmt = (n: number) => `${new Intl.NumberFormat("uk-UA").format(n).replace(/ /g, " ")} ₴`;
const BUDGETS = [12000, 15000, 20000, 30000];

export function BuildForm({ games, left }: { games: { id: string; name: string }[]; left: number | null }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; code?: string } | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [budget, setBudget] = useState("15000");
  const [remaining, setRemaining] = useState(left);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ result: Result; left: number | null }>("/api/build", {
        game: fd.get("game"),
        fps: Number(fd.get("fps")),
        budget: Number(String(fd.get("budget")).replace(/\s/g, "")),
      });
      setRes(r.result);
      setRemaining(r.left);
      requestAnimationFrame(() => {
        const el = document.getElementById(`${id}-res`);
        if (!el) return;
        el.focus({ preventScroll: true });
        const r = el.getBoundingClientRect();
        if (r.top > innerHeight * 0.6 || r.bottom < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (e) {
      const a = e as ApiError;
      setErr({ msg: a.message, code: a.code });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="two-col wide-right">
      <form className="card stack" onSubmit={onSubmit} noValidate data-testid="build-form">
        <fieldset className="field">
          <legend className="label">Гра</legend>
          <div className="games">
            {games.map((g, i) => (
              <label key={g.id} className="game">
                <input type="radio" name="game" value={g.id} defaultChecked={i === 5} />
                <span>{g.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend className="label">Бажаний FPS</legend>
          <div className="segmented">
            {[60, 100, 144].map((f) => (
              <label key={f}>
                <input type="radio" name="fps" value={f} defaultChecked={f === 60} />
                <span>{f} FPS</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label className="label" htmlFor={`${id}-b`}>
            Бюджет
          </label>
          <div className="input-wrap">
            <input id={`${id}-b`} name="budget" className="input num" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, "").slice(0, 6))} required />
            <span className="unit">₴</span>
          </div>
          <div className="chips" role="group" aria-label="Швидкий вибір бюджету">
            {BUDGETS.map((b) => (
              <button type="button" key={b} className="chip" aria-pressed={budget === String(b)} onClick={() => setBudget(String(b))}>
                {fmt(b)}
              </button>
            ))}
          </div>
        </div>
        {err ? (
          <div className="stack-sm">
            <p className="alert error" role="alert">
              {err.msg}
            </p>
            {err.code === "limit" ? (
              <Link href="/pro" className="btn primary block">
                <Icon name="bolt" size={18} /> Без обмежень з Pro
              </Link>
            ) : null}
          </div>
        ) : null}
        <button className="btn primary block" disabled={busy}>
          {busy ? "Підбираємо…" : "Підібрати збірку"}
        </button>
        {remaining != null ? (
          <p className="hint" data-testid="builds-left">
            Залишилось безкоштовних підборів цього місяця: {remaining}
          </p>
        ) : null}
      </form>

      <section className="card stack" aria-live="polite" aria-labelledby={`${id}-rh`} id={`${id}-res`} tabIndex={-1} data-testid="build-result">
        <h2 id={`${id}-rh`} className="h2">
          Результат
        </h2>
        {!res ? (
          <p className="muted">Тут з'явиться сумісна збірка з реальних оголошень: відеокарта, процесор, плата, пам'ять, накопичувач і блок живлення.</p>
        ) : res.status === "impossible" ? (
          <p className="alert info">{res.note}</p>
        ) : (
          <>
            <div className="row between wrap">
              <span className={`pill ${res.status === "ok" ? "" : "amber"}`}>
                ≈ {res.fpsLow}–{res.fpsHigh} FPS
              </span>
              {res.newPriceEstimate > res.total ? <span className="pill navy">економія ≈ {fmt(res.newPriceEstimate - res.total)}</span> : null}
            </div>
            {res.note ? <p className="alert info small">{res.note}</p> : null}
            <div className="parts">
              {res.parts.map((p) => (
                <div className="part" key={p.category}>
                  <div>
                    <div className="cat">{p.label}</div>
                    <Link className="nm" href={`/l/${p.listing.id}`}>
                      {p.model.name}
                    </Link>
                    <div className="tiny muted">
                      {p.listing.condition === "used" ? "б/у" : "нове"} · {p.listing.city}
                    </div>
                  </div>
                  <div className="pr num">{fmt(p.listing.price)}</div>
                </div>
              ))}
            </div>
            <div className="total">
              <span>Разом</span>
              <span className="num" data-testid="build-total">
                {fmt(res.total)}
              </span>
            </div>
            <p className="small muted">Нова така ж збірка в магазині: ≈ {fmt(res.newPriceEstimate)}. Корпус і кулер у підбір не входять.</p>
          </>
        )}
      </section>
    </div>
  );
}
