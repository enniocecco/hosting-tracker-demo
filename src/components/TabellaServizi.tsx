"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";

import type { ServizioInElenco } from "@/db/dati";
import { GESTIONE, STATI_SERVIZIO, TIPI_SERVIZIO, voci } from "@/lib/etichette";
import { filtraServizi, filtriInQuery, FILTRI_VUOTI, type FiltriServizi } from "@/lib/filtri";
import { costoAllAnno, costoDaInserire, fatturoAllAnno } from "@/lib/gestione";
import { euro, type ImportoECiclo } from "@/lib/importi";
import { valeCosto } from "@/lib/visibili";

import { ChiGestisce, ProssimaFattura } from "./gestione";
import { FatturoInRiga } from "./FatturoInRiga";
import { ImportoInRiga } from "./ImportoInRiga";
import { DaVerificare, Scadenza, Stato } from "./pezzi";

/** I filtri usati di rado: chiusi finché non servono. */
const RARI: readonly (keyof FiltriServizi)[] = ["fornitore", "server", "stato", "entro", "verifica"];

type Opzione = readonly [number, string];

/**
 * La tabella dei servizi. I servizi arrivano tutti insieme e i filtri lavorano qui,
 * nel browser: cambiano la tabella all'istante. L'indirizzo si aggiorna, così la
 * vista si può ricaricare o salvare.
 */
export function TabellaServizi({
  servizi,
  oggi,
  iniziali,
  clienti,
  fornitori,
  server,
}: {
  servizi: ServizioInElenco[];
  oggi: string;
  iniziali: FiltriServizi;
  clienti: readonly Opzione[];
  fornitori: readonly Opzione[];
  server: readonly Opzione[];
}) {
  const [filtri, segna] = useState(iniziali);
  // Prezzi e costi cambiati nella riga: valgono subito, prima che il server risponda.
  const [cambiati, segnaCambiati] = useState<Record<number, Partial<ServizioInElenco>>>({});
  const [arrivati, segnaArrivati] = useState(servizi);
  if (arrivati !== servizi) {
    // Dati nuovi dal server: dentro ci sono già i cambi.
    segnaArrivati(servizi);
    segnaCambiati({});
  }
  const ricerca = useDeferredValue(filtri.q);
  const attivi = useMemo(() => ({ ...filtri, q: ricerca }), [filtri, ricerca]);
  const conCambiati = useMemo(
    () => (Object.keys(cambiati).length === 0 ? servizi : servizi.map((s) => (cambiati[s.id] ? { ...s, ...cambiati[s.id] } : s))),
    [servizi, cambiati],
  );
  const elenco = useMemo(() => filtraServizi(conCambiati, attivi, oggi), [conCambiati, attivi, oggi]);
  const vivi = elenco.filter((s) => s.statoVero !== "disdetto");
  const fatturo = fatturoAllAnno(vivi);
  const costi = costoAllAnno(vivi);
  const conCosto = vivi.filter((s) => valeCosto(s) && s.costoCentesimi !== null).length;
  // Senza costo conta solo se il fornitore lo pago io (o non si sa ancora chi paga).
  const costiDaInserire = vivi.filter(costoDaInserire).length;

  const segnaImporto = (id: number, campo: "prezzo" | "costo") => (v: ImportoECiclo) =>
    segnaCambiati((prima) => ({
      ...prima,
      [id]: {
        ...prima[id],
        ...(campo === "prezzo"
          ? { prezzoCentesimi: v.centesimi, prezzoCiclo: v.ciclo }
          : { costoCentesimi: v.centesimi, costoCiclo: v.ciclo }),
      },
    }));
  const query = filtriInQuery(filtri);
  const [altri, segnaAltri] = useState(() => RARI.some((k) => iniziali[k]));

  useEffect(() => {
    window.history.replaceState(window.history.state, "", `/servizi${query}`);
  }, [query]);

  const cambia = (nome: keyof FiltriServizi) => (e: { target: { value: string } }) =>
    segna((prima) => ({ ...prima, [nome]: e.target.value }));
  const filtrato = Object.entries(filtri).some(([, v]) => v);

  return (
    <>
      <div className="filtri">
        <input
          type="search"
          className="campo cerca"
          placeholder="Cerca nome, cliente, note…"
          value={filtri.q}
          onChange={cambia("q")}
          aria-label="Cerca"
        />
        <select className="selezione" value={filtri.tipo} onChange={cambia("tipo")} aria-label="Tipo">
          <option value="">Tutti i tipi</option>
          {voci(TIPI_SERVIZIO).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select className="selezione" value={filtri.cliente} onChange={cambia("cliente")} aria-label="Cliente">
          <option value="">Tutti i clienti</option>
          <option value="nessuno">Senza cliente</option>
          {clienti.map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select className="selezione" value={filtri.gestione} onChange={cambia("gestione")} aria-label="Chi lo gestisce">
          <option value="">Chi lo gestisce: tutti</option>
          {voci(GESTIONE).map(([v, n]) => (
            <option key={v} value={v}>
              Lo gestisce: {n.toLowerCase()}
            </option>
          ))}
          <option value="nessuno">Chi lo gestisce: da verificare</option>
        </select>
        <select className="selezione" value={filtri.fattura} onChange={cambia("fattura")} aria-label="Lo fatturo">
          <option value="">Fatturati e no</option>
          <option value="si">Lo fatturo</option>
          <option value="da_fatturare">Da fatturare ora</option>
          <option value="presto">Da fatturare entro 30 giorni</option>
          <option value="fermo">Non fatturati da due cicli</option>
          <option value="compreso">Compresi in un altro</option>
          <option value="no">Non lo fatturo</option>
          <option value="nessuno">Lo fatturo? Da verificare</option>
        </select>
        {altri ? (
          <>
            <select className="selezione" value={filtri.fornitore} onChange={cambia("fornitore")} aria-label="Fornitore">
              <option value="">Tutti i fornitori</option>
              {fornitori.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select className="selezione" value={filtri.server} onChange={cambia("server")} aria-label="Server">
              <option value="">Tutti i server</option>
              {server.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select className="selezione" value={filtri.stato} onChange={cambia("stato")} aria-label="Stato">
              <option value="">Attivi e in scadenza</option>
              {voci(STATI_SERVIZIO).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select className="selezione" value={filtri.entro} onChange={cambia("entro")} aria-label="Scadenza">
              <option value="">Qualsiasi scadenza</option>
              <option value="30">Scade entro 30 giorni</option>
              <option value="60">Scade entro 60 giorni</option>
              <option value="90">Scade entro 90 giorni</option>
              <option value="scaduti">Scaduti</option>
            </select>
            <select className="selezione" value={filtri.verifica} onChange={cambia("verifica")} aria-label="Da verificare">
              <option value="">Verificati e no</option>
              <option value="si">Da verificare</option>
            </select>
          </>
        ) : (
          <button type="button" className="testuale" onClick={() => segnaAltri(true)}>
            Altri filtri
          </button>
        )}
      </div>

      <div className="testa-sezione" style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 6 }}>
        <span className="t2">
          {elenco.length === 1 ? "1 servizio" : `${elenco.length} servizi`} · fatturo {euro(fatturo)} all&apos;anno
          {conCosto > 0 ? (
            <>
              {" "}
              · costi {euro(costi)} · margine <span className="nero">{euro(fatturo - costi)}</span>
              {costiDaInserire > 0 ? ` · ${costiDaInserire} costi da inserire` : ""}
            </>
          ) : null}
        </span>
        <span className="azioni">
          {filtrato ? (
            <button type="button" className="testuale" onClick={() => segna(FILTRI_VUOTI)}>
              Togli i filtri
            </button>
          ) : null}
          <a className="link" href={`/servizi/csv${query}`} download>
            Esporta CSV
          </a>
        </span>
      </div>

      {elenco.length === 0 ? (
        <p className="vuoto">Nessun servizio con questi filtri.</p>
      ) : (
        <div className="tabella-contenitore">
          <table className="tabella a-elenco">
            <thead>
              <tr>
                <th>Servizio</th>
                <th>Cliente</th>
                <th>Gestisce</th>
                <th>Fornitore · server</th>
                <th>Scadenza</th>
                <th>Lo fatturo</th>
                <th>Costo per me</th>
                <th>Prossima fattura</th>
              </tr>
            </thead>
            <tbody>
              {elenco.map((s) => (
                <tr key={s.id}>
                  <td className="principale">
                    <Link href={`/servizi/${s.id}`}>{s.nome}</Link>
                    <span className="sotto">
                      {TIPI_SERVIZIO[s.tipo]}
                      {s.statoVero === "disdetto" ? " · disdetto" : ""} <DaVerificare si={s.daVerificare} />
                    </span>
                  </td>
                  <td>
                    {s.clienteId ? (
                      <Link href={`/clienti/${s.clienteId}`}>{s.nomeCliente}</Link>
                    ) : (
                      <span className="t3">Senza cliente</span>
                    )}
                  </td>
                  <td data-etichetta="Gestisce">
                    <ChiGestisce s={s} />
                  </td>
                  <td className={s.nomeFornitore || s.nomeServer || s.nomeRegistrar ? undefined : "vuota"}>
                    {s.nomeRegistrar ?? s.nomeFornitore ?? s.nomeServer ?? <span className="t3">—</span>}
                    {s.nomeServer && (s.nomeFornitore ?? s.nomeRegistrar) ? <span className="sotto">{s.nomeServer}</span> : null}
                  </td>
                  <td className="lato">
                    {s.statoVero === "scaduto" && !s.scadenza ? (
                      <Stato stato={s.statoVero} />
                    ) : (
                      <Scadenza data={s.scadenza} oggi={oggi} stato={s.statoVero} />
                    )}
                  </td>
                  <td className="lato">
                    <FatturoInRiga s={s} cambiato={segnaImporto(s.id, "prezzo")} />
                  </td>
                  <td data-etichetta="Costo" className={valeCosto(s) && s.costoCentesimi !== null ? undefined : "vuota"}>
                    {/* Il fornitore lo paga il cliente, o nessuno: per me non costa niente. */}
                    {valeCosto(s) ? (
                      <ImportoInRiga
                        id={s.id}
                        campo="costo"
                        centesimi={s.costoCentesimi}
                        ciclo={s.costoCiclo}
                        etichetta="Costo per me"
                        cambiato={segnaImporto(s.id, "costo")}
                      />
                    ) : null}
                  </td>
                  <td data-etichetta="Prossima fattura" className={s.fatturazione === "si" ? undefined : "vuota"}>
                    <ProssimaFattura s={s} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
