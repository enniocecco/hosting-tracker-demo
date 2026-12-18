"use client";

import { useRef, useState, useTransition } from "react";

/**
 * «Elimina», con la conferma prima. L'azione riceve l'id e, se va bene, porta
 * altrove da sé (redirect); se no restituisce il motivo.
 */
export function Elimina({
  azione,
  id,
  cosa,
  conseguenze,
  etichetta = "Elimina",
}: {
  azione: (id: number) => Promise<{ errore: string } | void>;
  id: number;
  /** «il cliente Rossi», «questo servizio»… */
  cosa: string;
  conseguenze?: string;
  /** Il testo del pulsante che apre la conferma. */
  etichetta?: string;
}) {
  const finestra = useRef<HTMLDialogElement>(null);
  const [inCorso, avvia] = useTransition();
  const [errore, segnaErrore] = useState<string | null>(null);

  return (
    <>
      <button type="button" className="testuale" onClick={() => finestra.current?.showModal()}>
        {etichetta}
      </button>
      <dialog ref={finestra} className="conferma" aria-labelledby={`elimina-${id}`}>
        <h2 id={`elimina-${id}`}>Eliminare {cosa}?</h2>
        <p>{conseguenze ?? "Non si può tornare indietro."}</p>
        {errore ? <p className="errore">{errore}</p> : null}
        <div className="azioni">
          <button type="button" className="pulsante" onClick={() => finestra.current?.close()} autoFocus>
            Annulla
          </button>
          <button
            type="button"
            className="pulsante primo"
            disabled={inCorso}
            onClick={() =>
              avvia(async () => {
                const esito = await azione(id);
                if (esito?.errore) segnaErrore(esito.errore);
                // Se l'azione non porta altrove, la pagina resta: la finestra si chiude.
                else finestra.current?.close();
              })
            }
          >
            {inCorso ? "Elimino…" : "Elimina"}
          </button>
        </div>
      </dialog>
    </>
  );
}
