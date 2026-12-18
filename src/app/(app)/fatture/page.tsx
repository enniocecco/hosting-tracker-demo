import { Suspense } from "react";

import { AggiornaFic } from "@/components/AggiornaFic";
import { Attesa } from "@/components/Attesa";
import { ElencoFatture } from "@/components/ElencoFatture";
import { elencoFatture, ultimeImportazioni } from "@/db/dati";
import { richiediAccesso } from "@/lib/auth";
import { fonteCollegata } from "@/lib/fic/fonte";

export const metadata = { title: "Fatture" };

export default function PaginaFatture() {
  return (
    <>
      <div className="testa">
        <h1>Fatture</h1>
        <Suspense fallback={<span />}>
          <Pulsante />
        </Suspense>
      </div>
      <Suspense fallback={<Attesa righe={12} />}>
        <Contenuto />
      </Suspense>
    </>
  );
}

async function Pulsante() {
  await richiediAccesso();
  return <AggiornaFic configurato={fonteCollegata() !== null} />;
}

async function Contenuto() {
  await richiediAccesso();
  const [fatture, [ultima]] = await Promise.all([elencoFatture(), ultimeImportazioni()]);
  return (
    <>
      {ultima ? (
        <p className="t3" style={{ marginTop: -12, marginBottom: 16, fontSize: 12.5 }}>
          Ultimo aggiornamento:{" "}
          {new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" }).format(
            ultima.iniziata,
          )}
          {ultima.esito && ultima.esito !== "ok" ? ` · non riuscito: ${ultima.esito}` : ""}
        </p>
      ) : null}
      <ElencoFatture fatture={fatture} />
    </>
  );
}
