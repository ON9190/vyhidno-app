"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { CATEGORIES, MODELS, REGIONS } from "@/lib/catalog";
import { api, ApiError } from "./api";
import { Icon } from "./Icon";

export function WishForm({ preset, full = false, limit = 3 }: { preset?: { modelId: string; maxPrice?: number }; full?: boolean; limit?: number }) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; field?: string } | null>(null);
  const [ok, setOk] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const presetModel = MODELS.find((m) => m.id === preset?.modelId);
  const [cat, setCat] = useState<string>(presetModel?.category ?? "");
  const [model, setModel] = useState<string>(presetModel?.id ?? "");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    setOk(false);
    try {
      await api("/api/wishes", {
        modelId: fd.get("modelId"),
        maxPrice: Number(String(fd.get("maxPrice")).replace(/\s/g, "")),
        condition: fd.get("condition"),
        region: fd.get("region"),
      });
      setOk(true);
      formRef.current?.reset();
      setModel("");
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setErr({ msg: a.message, field: a.field });
    } finally {
      setBusy(false);
    }
  }

  const okNote = ok ? (
    <p className="alert ok" role="status">
      Бажання додано. Повідомимо, щойно з'явиться.
    </p>
  ) : null;

  if (full)
    return (
      <div className="stack-sm">
        {okNote}
        <p className="alert info">У безкоштовному плані — до {limit} бажань. З Pro — без обмежень і перевірка кожні 5 хвилин.</p>
        <Link href="/pro" className="btn primary block">
          <Icon name="bolt" size={18} /> Перейти на Pro
        </Link>
      </div>
    );

  return (
    <form ref={formRef} className="stack" onSubmit={onSubmit} noValidate data-testid="wish-form">
      <div className="field">
        <label className="label" htmlFor={`${id}-c`}>
          Категорія
        </label>
        <select
          id={`${id}-c`}
          className="select"
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setModel("");
          }}
        >
          <option value="" disabled>
            Оберіть категорію
          </option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-m`}>
          Модель
        </label>
        <select
          id={`${id}-m`}
          name="modelId"
          className="select"
          required
          disabled={!cat}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          aria-invalid={err?.field === "modelId" || undefined}
        >
          <option value="" disabled>
            {cat ? "Оберіть модель" : "Спершу оберіть категорію"}
          </option>
          {MODELS.filter((m) => m.category === cat).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-p`}>
          Максимальна ціна
        </label>
        <div className="input-wrap">
          <input
            id={`${id}-p`}
            name="maxPrice"
            className="input num"
            inputMode="numeric"
            pattern="[0-9 ]*"
            required
            placeholder="8000"
            defaultValue={preset?.maxPrice ?? ""}
            aria-invalid={err?.field === "maxPrice" || undefined}
            aria-describedby={`${id}-ph`}
          />
          <span className="unit">₴</span>
        </div>
        <span id={`${id}-ph`} className="hint">
          Повідомимо про оголошення з ціною не вищою за цю.
        </span>
      </div>
      <fieldset className="field">
        <legend className="label">Стан</legend>
        <div className="segmented">
          {[
            ["any", "Будь-який"],
            ["used", "Б/у"],
            ["new", "Нове"],
          ].map(([v, l]) => (
            <label key={v}>
              <input type="radio" name="condition" value={v} defaultChecked={v === "any"} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label className="label" htmlFor={`${id}-r`}>
          Регіон
        </label>
        <select id={`${id}-r`} name="region" className="select" defaultValue="all">
          <option value="all">Вся Україна</option>
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      {err ? (
        <p className="alert error" role="alert">
          {err.msg}
        </p>
      ) : null}
      {okNote}
      <button className="btn primary block" disabled={busy}>
        <Icon name="plus" size={18} /> {busy ? "Додаємо…" : "Додати бажання"}
      </button>
    </form>
  );
}

export function DeleteWish({ id, name }: { id: number; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="iconbtn"
      aria-label={`Видалити бажання ${name}`}
      disabled={busy}
      onClick={async () => {
        if (!confirm(`Видалити бажання «${name}»?`)) return;
        setBusy(true);
        try {
          await api(`/api/wishes/${id}`, undefined, "DELETE");
          router.refresh();
        } catch (e) {
          alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Icon name="trash" size={20} />
    </button>
  );
}
