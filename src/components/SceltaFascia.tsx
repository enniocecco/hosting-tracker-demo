"use client";

import { useState, type ReactNode } from "react";

/** 30 · 60 · 90 giorni: si cambia sul posto, senza chiedere niente al server. */
export function SceltaFascia({
  fasce,
}: {
  fasce: readonly { chiave: string; nome: string; quanti: number; contenuto: ReactNode }[];
}) {
  const [scelta, segna] = useState(fasce[0]?.chiave);
  const attiva = fasce.find((f) => f.chiave === scelta) ?? fasce[0];
  return (
    <>
      <div className="scelta" role="tablist" style={{ marginBottom: 10 }}>
        {fasce.map((f) => (
          <a
            key={f.chiave}
            href={`#${f.chiave}`}
            role="tab"
            aria-selected={f.chiave === attiva.chiave}
            aria-current={f.chiave === attiva.chiave ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              segna(f.chiave);
            }}
          >
            {f.nome} <span className="t3">{f.quanti}</span>
          </a>
        ))}
      </div>
      <div role="tabpanel">{attiva.contenuto}</div>
    </>
  );
}
