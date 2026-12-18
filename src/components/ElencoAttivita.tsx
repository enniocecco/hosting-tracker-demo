"use client";

import Link from "next/link";
import { useState } from "react";

import type { AttivitaInVista } from "@/db/ore";
import { dataBreve } from "@/lib/date";
import { durata, tempoPerCampo } from "@/lib/ore";

import { Elimina } from "./Elimina";
import { ModuloAttivita, type ValoriAttivita } from "./ModuloAttivita";

type Opzione = readonly [number, string];

export interface OpzioniAttivita {
  servizi: readonly Opzione[];
  pacchetti: readonly Opzione[];
}

/**
 * Le attività, le più recenti in cima. «Modifica» apre la riga sul posto,
 * «Elimina» chiede prima conferma.
 */
export function ElencoAttivita({
  attivita,
  opzioni,
  modifica,
  elimina,
  mostraCliente = false,
  vuoto = "Nessuna attività.",
  prime,
}: {
  attivita: readonly (AttivitaInVista & { inCorso?: boolean })[];
  /** Per la modifica: i siti e i pacchetti del cliente dell'attività. */
  opzioni: (a: AttivitaInVista) => OpzioniAttivita;
  modifica: (id: number, valori: ValoriAttivita) => Promise<string | null>;
  elimina: (id: number) => Promise<string | null>;
  mostraCliente?: boolean;
  vuoto?: string;
  /** Quante mostrarne prima di «Mostra tutte». */
  prime?: number;
}) {
  const [aperta, segnaAperta] = useState<number | null>(null);
  const [tutte, segnaTutte] = useState(false);
  if (attivita.length === 0) return <p className="vuoto">{vuoto}</p>;
  const nascoste = prime !== undefined && !tutte ? Math.max(0, attivita.length - prime) : 0;
  const visibili = nascoste > 0 ? attivita.slice(0, prime) : attivita;
  const colonne = mostraCliente ? 5 : 4;
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco attivita">
        <thead>
          <tr>
            <th>Data</th>
            {mostraCliente ? <th>Cliente</th> : null}
            <th>Attività</th>
            <th className="num">Tempo</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {visibili.map((a) => {
            if (aperta === a.id) {
              const o = opzioni(a);
              // Il sito già scelto resta fra le scelte anche se oggi non ci sarebbe.
              const siti =
                a.servizioId && !o.servizi.some(([id]) => id === a.servizioId)
                  ? [...o.servizi, [a.servizioId, a.nomeServizio ?? "Servizio"] as const]
                  : o.servizi;
              return (
                <tr key={a.id} className="in-modifica">
                  <td colSpan={colonne}>
                    <ModuloAttivita
                      iniziali={{
                        data: a.data,
                        descrizione: a.descrizione,
                        tempo: tempoPerCampo(a.minuti),
                        servizioId: a.servizioId ? String(a.servizioId) : "",
                        pacchettoId: String(a.pacchettoId),
                      }}
                      servizi={siti}
                      pacchetti={o.pacchetti.map(([id, nome]) => [String(id), nome] as const)}
                      pulsante="Salva"
                      svuota={false}
                      fuoco
                      annulla={() => segnaAperta(null)}
                      invia={async (valori) => {
                        const esito = await modifica(a.id, valori);
                        if (!esito) segnaAperta(null);
                        return esito;
                      }}
                    />
                  </td>
                </tr>
              );
            }
            return (
              <tr key={a.id} className={a.inCorso ? "in-corso" : undefined}>
                <td className="nowrap">{dataBreve(a.data)}</td>
                {mostraCliente ? (
                  <td>
                    <Link href={`/clienti/${a.clienteId}`}>{a.nomeCliente}</Link>
                  </td>
                ) : null}
                <td className="principale">
                  <span className="testo-attivita">{a.descrizione}</span>
                  {a.nomeServizio ? <span className="sotto">{a.nomeServizio}</span> : null}
                </td>
                <td className="num lato">{durata(a.minuti)}</td>
                <td className="num azioni-riga">
                  {a.inCorso || a.id < 0 ? (
                    <span className="t3">salvo…</span>
                  ) : (
                    <span className="azioni-attivita-riga">
                      <button type="button" className="testuale" onClick={() => segnaAperta(a.id)}>
                        Modifica
                      </button>
                      <Elimina
                        azione={async (id) => {
                          const esito = await elimina(id);
                          return esito ? { errore: esito } : undefined;
                        }}
                        id={a.id}
                        cosa="questa attività"
                        conseguenze={`«${a.descrizione}», ${durata(a.minuti)} del ${dataBreve(a.data)}: le ore tornano nel pacchetto.`}
                      />
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {nascoste > 0 ? (
        <button type="button" className="testuale mostra-tutte" onClick={() => segnaTutte(true)}>
          Mostra tutte · altre {nascoste}
        </button>
      ) : null}
    </div>
  );
}
