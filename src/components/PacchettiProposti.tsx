"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { confermaPacchettoProposto, scartaPacchettoProposto } from "@/actions/ore";
import type { PropostaPacchetto } from "@/db/ore";
import { dataBreve } from "@/lib/date";
import { euro } from "@/lib/importi";
import { ore } from "@/lib/ore";

type Opzione = readonly [number, string];

/**
 * Le righe di fattura che sembrano pacchetti ore. Non diventano pacchetti da sole:
 * l'utente controlla ore e scadenza e conferma, o dice che non lo sono.
 */
export function PacchettiProposti({
  proposte,
  clienti,
}: {
  proposte: readonly PropostaPacchetto[];
  clienti: readonly Opzione[];
}) {
  const [fatte, segnaFatte] = useState<ReadonlySet<number>>(new Set());
  const rimaste = proposte.filter((p) => !fatte.has(p.rigaId));
  if (rimaste.length === 0) return null;
  return (
    <section className="sezione pacchetti-proposti" id="pacchetti-ore">
      <div className="testa-sezione">
        <h2>Pacchetti ore da confermare · {rimaste.length}</h2>
        <span className="t2">dalle righe delle fatture</span>
      </div>
      <ul className="proposte-ore">
        {rimaste.map((p) => (
          <Proposta
            key={p.rigaId}
            proposta={p}
            clienti={clienti}
            fatto={() => segnaFatte((prima) => new Set(prima).add(p.rigaId))}
          />
        ))}
      </ul>
    </section>
  );
}

function Proposta({
  proposta: p,
  clienti,
  fatto,
}: {
  proposta: PropostaPacchetto;
  clienti: readonly Opzione[];
  fatto: () => void;
}) {
  const [clienteId, segnaCliente] = useState(p.clienteId ? String(p.clienteId) : "");
  const [quante, segnaQuante] = useState(ore(p.minuti));
  const [scadenza, segnaScadenza] = useState(p.scadenza ?? "");
  const [errore, segnaErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();

  const esegui = (azione: () => Promise<{ errore: string } | void>) =>
    avvia(async () => {
      segnaErrore(null);
      const esito = await azione().catch(() => ({ errore: "Non riuscito: riprova." }));
      if (esito?.errore) segnaErrore(esito.errore);
      else fatto();
    });
  const conferma = () =>
    esegui(() =>
      confermaPacchettoProposto(p.rigaId, {
        clienteId: clienteId ? Number(clienteId) : null,
        ore: quante,
        scadenza: scadenza || null,
      }),
    );

  return (
    <li className="proposta-ore">
      <div className="proposta-testo">
        {p.clienteId ? (
          <Link href={`/clienti/${p.clienteId}`} className="nero">
            {p.nomeCliente}
          </Link>
        ) : (
          <span className="nero">{p.nomeCliente ?? "Cliente sconosciuto"}</span>
        )}
        <span className="t2"> · {p.descrizione}</span>
        <span className="sotto">
          <Link href={`/fatture/${p.fatturaId}`} className="link">
            Fattura {p.numeroFattura ? `n. ${p.numeroFattura} ` : ""}del {dataBreve(p.dataFattura)}
          </Link>{" "}
          · {euro(p.importoCentesimi)}
          {p.allAnno ? " · ore all'anno: controlla la scadenza" : ""}
        </span>
      </div>
      <form
        className="proposta-campi"
        onSubmit={(e) => {
          e.preventDefault();
          conferma();
        }}
      >
        {p.clienteId ? null : (
          <select
            className="selezione piccola"
            aria-label="Cliente"
            value={clienteId}
            onChange={(e) => segnaCliente(e.target.value)}
          >
            <option value="">Cliente…</option>
            {clienti.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        )}
        <label className="t2">
          Ore{" "}
          <input
            className="campo piccolo ore-proposte"
            inputMode="decimal"
            aria-label="Ore comprate"
            value={quante}
            onChange={(e) => segnaQuante(e.target.value)}
          />
        </label>
        <label className="t2">
          Scade il{" "}
          <input
            className="campo piccolo"
            type="date"
            aria-label="Scade il"
            value={scadenza}
            onChange={(e) => segnaScadenza(e.target.value)}
          />
        </label>
        <button type="submit" className="pulsante piccolo" disabled={inCorso}>
          {inCorso ? "…" : "Confermo"}
        </button>
        <button
          type="button"
          className="testuale"
          disabled={inCorso}
          onClick={() => esegui(() => scartaPacchettoProposto(p.rigaId))}
        >
          Non è un pacchetto
        </button>
        {errore ? (
          <span className="errore" role="alert">
            {errore}
          </span>
        ) : null}
      </form>
    </li>
  );
}
