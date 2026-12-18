"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { aggiornaFatture } from "@/actions/fatture";

/** «Aggiorna da Fatture in Cloud»: legge tutto di nuovo, senza creare doppioni. */
export function AggiornaFic({ configurato }: { configurato: boolean }) {
  const [inCorso, avvia] = useTransition();
  const [messaggio, segna] = useState<string | null>(null);
  const router = useRouter();

  return (
    <span className="azioni">
      {messaggio ? (
        <span className="t2" aria-live="polite">
          {messaggio}
        </span>
      ) : null}
      <button
        type="button"
        className="pulsante primo"
        disabled={inCorso || !configurato}
        title={configurato ? undefined : "Nessuna fonte collegata: vedi lib/fic/fonte.ts"}
        onClick={() =>
          avvia(async () => {
            segna(null);
            const esito = await aggiornaFatture();
            if ("errore" in esito) {
              segna(esito.errore);
              return;
            }
            segna(
              `Fatto: ${esito.fatture} fatture (${esito.fattureNuove} nuove), ${esito.clienti} clienti (${esito.clientiNuovi} nuovi), ${esito.serviziNuovi} servizi nuovi da verificare.`,
            );
            router.refresh();
          })
        }
      >
        {inCorso ? "Aggiorno…" : "Aggiorna da Fatture in Cloud"}
      </button>
    </span>
  );
}
