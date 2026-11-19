import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="auth">
      <div className="card stack">
        <h1>Сторінку не знайдено</h1>
        <p className="muted">Можливо, оголошення вже зникло або посилання неправильне.</p>
        <Link href="/znakhidky" className="btn primary block">
          До знахідок
        </Link>
      </div>
    </main>
  );
}
