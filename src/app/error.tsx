"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="auth">
      <div className="card stack">
        <h1>Щось пішло не так</h1>
        <p className="muted">Ми вже знаємо про помилку. Спробуйте ще раз за мить.</p>
        <button className="btn primary block" onClick={() => reset()}>
          Спробувати знову
        </button>
      </div>
    </div>
  );
}
