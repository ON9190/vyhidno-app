import { getModel } from "@/lib/catalog";
import { uah, ago } from "@/lib/format";
import type { Listing } from "@/lib/listings";
import { DealCard } from "./DealCard";
import { Icon, LogoMark } from "./Icon";

/** Push-сповіщення так, як його бачить користувач (дані — справжня знахідка з бази). */
export function PushMock({ l, when = "зараз", className = "" }: { l: Listing; when?: string; className?: string }) {
  const m = getModel(l.model_id);
  const save = l.median_at_post ? l.median_at_post - l.price : 0;
  return (
    <div className={`push ${className}`}>
      <LogoMark size={28} />
      <div className="push-body">
        <div className="push-top">
          <b>Вигідно</b>
          <span>{when}</span>
        </div>
        <div className="push-title">
          {m?.name ?? l.title} за <span className="num">{uah(l.price)}</span>
        </div>
        <div className="push-text">
          На <span className="num">{uah(save)}</span> дешевше ринку · {l.city}
        </div>
      </div>
    </div>
  );
}

/** Телефон зі сповіщенням зверху і стрічкою знахідок під ним. */
export function PhoneMock({ deals, at }: { deals: Listing[]; at: number }) {
  if (!deals.length) return null;
  return (
    <div className="phone" aria-hidden="true" inert>
      <div className="phone-screen">
        <PushMock l={deals[0]} when={ago(deals[0].posted_at, at)} className="push-drop" />
        <div className="phone-head">
          <span className="phone-h">Знахідки</span>
          <span className="pill">−{Math.round(deals[0].discount_pct ?? 0)}%</span>
        </div>
        <div className="phone-feed">
          {deals.map((l) => (
            <DealCard key={l.id} l={l} at={at} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Форма бажання — вигляд, без полів вводу (це картинка кроку, а не форма). */
export function WishMock({ model, max }: { model: string; max: number }) {
  return (
    <div className="mock-card wish-mock" aria-hidden="true">
      <div className="mock-h">Додати бажання</div>
      <div className="mock-label">Модель</div>
      <div className="mock-field">
        {model} <span className="mock-chev">⌄</span>
      </div>
      <div className="mock-label">Максимальна ціна</div>
      <div className="mock-field num">{uah(max)}</div>
      <div className="mock-label">Стан</div>
      <div className="mock-seg">
        <span>Будь-який</span>
        <span className="on">Б/у</span>
        <span>Нове</span>
      </div>
      <div className="mock-btn">
        <Icon name="plus" size={18} /> Додати бажання
      </div>
    </div>
  );
}

/** Кілька сповіщень підряд — як вони накопичуються на екрані блокування. */
export function PushStack({ deals, at }: { deals: Listing[]; at: number }) {
  return (
    <div className="push-stack" aria-hidden="true">
      {deals.slice(0, 3).map((l, i) => (
        <PushMock key={l.id} l={l} when={i === 0 ? "зараз" : ago(l.posted_at, at)} />
      ))}
    </div>
  );
}
