"use client";

import { useState, useTransition } from "react";

/** Un pulsante che fa una cosa sola sul server (Confermo, Collega) e dice com'è andata. */
export function PulsanteAzione({
  azione,
  etichetta,
  fatto,
  primo = false,
  piccolo = false,
}: {
  azione: () => Promise<{ errore: string } | void>;
  etichetta: string;
  /** Il testo dopo: «Confermato». */
  fatto: string;
  primo?: boolean;
  piccolo?: boolean;
}) {
  const [inCorso, avvia] = useTransition();
  const [riuscito, segnaRiuscito] = useState(false);
  const [errore, segnaErrore] = useState<string | null>(null);
  if (riuscito) return <span className="esito">{fatto}</span>;
  return (
    <>
      <button
        type="button"
        className={`pulsante${primo ? " primo" : ""}${piccolo ? " piccolo" : ""}`}
        disabled={inCorso}
        onClick={() =>
          avvia(async () => {
            try {
              const esito = await azione();
              if (esito?.errore) segnaErrore(esito.errore);
              else segnaRiuscito(true);
            } catch {
              segnaErrore("Non riuscito: riprova.");
            }
          })
        }
      >
        {inCorso ? "…" : etichetta}
      </button>
      {errore ? <span className="errore"> {errore}</span> : null}
    </>
  );
}
