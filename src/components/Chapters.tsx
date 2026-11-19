"use client";
import { useEffect, useRef, useState } from "react";

/**
 * «Закріплені розділи» (pinned-chapters зі скіла taste): секція тримається на екрані, поки
 * відвідувач гортає, кроки ліворуч відкриваються по черзі, картинка праворуч змінюється.
 * Живий режим — лише від 1024px на екрані від 640px і без зменшення руху; інакше кожен крок
 * стоїть статично зі своєю картинкою. Сторінка гортається сама (position: sticky), без перехоплень.
 */
export function Chapters({ title, lead, steps }: { title: string; lead?: string; steps: { title: string; text: string; visual: React.ReactNode }[] }) {
  const root = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  const [on, setOn] = useState(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mqWide = matchMedia("(min-width: 1024px) and (min-height: 640px)");
    const mqRed = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setLive(mqWide.matches && !mqRed.matches);
    sync();
    mqWide.addEventListener("change", sync);
    mqRed.addEventListener("change", sync);
    return () => {
      mqWide.removeEventListener("change", sync);
      mqRed.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!live || !el) return;
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - innerHeight;
      const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
      setOn(Math.min(steps.length - 1, Math.floor(p * steps.length)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    tick();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [live, steps.length]);

  return (
    <section ref={root} className={`site-sec chapters${live ? " is-live" : ""}`} aria-labelledby="h-chapters">
      <div className="wrap ch-grid">
        <div className="ch-text">
          <h2 id="h-chapters">{title}</h2>
          {lead ? <p className="sec-lead">{lead}</p> : null}
          <ol className="ch-steps">
            {steps.map((s, i) => (
              <li key={s.title} className={`ch-step${live && i === on ? " is-on" : ""}`}>
                <span className="ch-n num">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>
                  <span>{s.text}</span>
                </p>
                {!live ? <div className="ch-visual">{s.visual}</div> : null}
              </li>
            ))}
          </ol>
        </div>
        {live ? (
          <div className="ch-frame" aria-hidden="true">
            {steps.map((s, i) => (
              <div key={s.title} className={`ch-visual${i === on ? " is-on" : ""}${i < on ? " is-past" : ""}`}>
                {s.visual}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
