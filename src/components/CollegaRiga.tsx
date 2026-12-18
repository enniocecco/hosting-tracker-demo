"use client";

import { useOptimistic, useState, useTransition } from "react";

import { collegaRiga } from "@/actions/fatture";

/** Il servizio a cui appartiene una riga di fattura: si sceglie e si salva subito. */
export function CollegaRiga({
  rigaId,
  servizioId,
  servizi,
}: {
  rigaId: number;
  servizioId: number | null;
  servizi: readonly { id: number; nome: string; tipo: string }[];
}) {
  const [inCorso, avvia] = useTransition();
  const [valore, segna] = useOptimistic(servizioId);
  const [errore, segnaErrore] = useState<string | null>(null);
  return (
    <>
      <select
        className="selezione"
        style={{ maxWidth: 260, width: "100%" }}
        value={valore ?? ""}
        disabled={inCorso}
        aria-label="Servizio collegato"
        onChange={(e) => {
          const nuovo = e.target.value ? Number(e.target.value) : null;
          avvia(async () => {
            segna(nuovo);
            const esito = await collegaRiga(rigaId, nuovo);
            segnaErrore(esito?.errore ?? null);
          });
        }}
      >
        <option value="">Nessun servizio</option>
        {servizi.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome} · {s.tipo}
          </option>
        ))}
      </select>
      {errore ? <span className="errore">{errore}</span> : null}
    </>
  );
}
