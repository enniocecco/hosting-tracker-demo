"use client";

export default function Errore({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div style={{ display: "grid", gap: 12, justifyItems: "start", paddingTop: 24 }}>
      <h1>Qualcosa non ha funzionato</h1>
      <p className="t2">
        {error.message?.includes("DATABASE_URL") ? error.message : "Non riesco a leggere i dati in questo momento."}
      </p>
      <button type="button" className="pulsante" onClick={reset}>
        Riprova
      </button>
    </div>
  );
}
