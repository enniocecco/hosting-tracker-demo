import Link from "next/link";

export default function NonTrovata() {
  return (
    <main className="ingresso">
      <div style={{ display: "grid", gap: 12, justifyItems: "start" }}>
        <h1>Pagina non trovata</h1>
        <Link href="/" className="link">
          Torna alla panoramica
        </Link>
      </div>
    </main>
  );
}
