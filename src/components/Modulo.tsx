"use client";

import { startTransition, useActionState, useEffect, useState, type ReactNode } from "react";

import { STATO_INIZIALE, type StatoModulo } from "@/lib/moduli";

/**
 * Un modulo che salva con una Server Action.
 *
 * L'invio passa da `onSubmit` invece che da `action`: così, se il server rifiuta un
 * campo, quello che si era scritto resta lì (React svuoterebbe il modulo).
 */
export function Modulo({
  azione,
  children,
  pulsante = "Salva",
  annulla,
  extra,
}: {
  azione: (stato: StatoModulo, dati: FormData) => Promise<StatoModulo>;
  children: ReactNode;
  pulsante?: string;
  annulla?: ReactNode;
  extra?: ReactNode;
}) {
  const [stato, invia, inCorso] = useActionState(azione, STATO_INIZIALE);
  const [visto, segnaVisto] = useState<number | undefined>(undefined);
  const salvatoOra = stato.salvato !== undefined && stato.salvato !== visto;

  useEffect(() => {
    if (stato.salvato === undefined) return;
    const t = setTimeout(() => segnaVisto(stato.salvato), 2500);
    return () => clearTimeout(t);
  }, [stato.salvato]);

  return (
    <form
      className="modulo"
      onSubmit={(evento) => {
        evento.preventDefault();
        const dati = new FormData(evento.currentTarget);
        // Dentro una transizione: così «Salvo…» si vede mentre il server lavora.
        startTransition(() => invia(dati));
      }}
      noValidate={false}
    >
      {children}
      <div className="piede-modulo">
        <button type="submit" className="pulsante primo" disabled={inCorso}>
          {inCorso ? "Salvo…" : pulsante}
        </button>
        {annulla}
        <span aria-live="polite">
          {stato.errore ? <span className="errore">{stato.errore}</span> : null}
          {!stato.errore && salvatoOra ? <span className="esito">Salvato.</span> : null}
        </span>
        {extra ? <span style={{ marginLeft: "auto" }}>{extra}</span> : null}
      </div>
    </form>
  );
}
