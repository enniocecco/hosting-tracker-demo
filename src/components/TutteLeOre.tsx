"use client";

import Link from "next/link";
import { startTransition, useEffect, useOptimistic, useState } from "react";

import { eliminaAttivita, modificaAttivita } from "@/actions/ore";
import type { AttivitaInVista, PacchettoInVista } from "@/db/ore";
import { dataBreve } from "@/lib/date";
import { daRivendere, leggiTempo, nelPeriodo, nomePacchetto, ore, PERIODI, type Periodo, type Saldo } from "@/lib/ore";

import { applica, StatoOre } from "./BloccoOre";
import { ElencoAttivita } from "./ElencoAttivita";
import type { ValoriAttivita } from "./ModuloAttivita";

type Opzione = readonly [number, string];
type Pacchetto = PacchettoInVista & { saldo: Saldo };

const somma = (elenco: readonly { minuti: number }[]) => elenco.reduce((t, a) => t + a.minuti, 0);

/** La pagina «Ore»: i pacchetti di tutti i clienti e le attività, per cliente e periodo. */
export function TutteLeOre({
  oggi,
  pacchetti,
  attivita,
  siti,
  iniziali,
}: {
  oggi: string;
  pacchetti: readonly Pacchetto[];
  attivita: readonly AttivitaInVista[];
  /** I siti fra cui scegliere, per cliente. */
  siti: Readonly<Record<number, readonly Opzione[]>>;
  iniziali: { cliente: string; periodo: Periodo };
}) {
  const [cliente, segnaCliente] = useState(iniziali.cliente);
  const [periodo, segnaPeriodo] = useState<Periodo>(iniziali.periodo);
  const [elenco, cambia] = useOptimistic(attivita as (AttivitaInVista & { inCorso?: boolean })[], applica);

  useEffect(() => {
    const q = new URLSearchParams();
    if (cliente) q.set("cliente", cliente);
    if (periodo) q.set("periodo", periodo);
    const testo = q.toString();
    window.history.replaceState(window.history.state, "", `/ore${testo ? `?${testo}` : ""}`);
  }, [cliente, periodo]);

  const clienti = [...new Map(pacchetti.map((p) => [p.clienteId, p.nomeCliente])).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const delCliente = <T extends { clienteId: number }>(v: T) => !cliente || v.clienteId === Number(cliente);
  const suoi = pacchetti.filter(delCliente);
  const aperti = suoi.filter((p) => !p.chiuso);
  const chiusi = suoi.filter((p) => p.chiuso);
  const conOre = aperti.filter((p) => p.saldo.rimasti > 0 && p.saldo.stato !== "scaduto");
  const inPiu = aperti.filter((p) => p.saldo.inPiu > 0);
  const rivendere = daRivendere(aperti);
  const visibili = elenco.filter((a) => delCliente(a) && nelPeriodo(a.data, periodo, oggi));
  const questoMese = elenco.filter((a) => delCliente(a) && nelPeriodo(a.data, "mese", oggi));
  const meseScorso = elenco.filter((a) => delCliente(a) && nelPeriodo(a.data, "scorso", oggi));

  const pacchettiDi = (clienteId: number, tieni: number) =>
    pacchetti.filter((p) => p.clienteId === clienteId && (!p.chiuso || p.id === tieni)).map((p) => [p.id, nomePacchetto(p)] as const);

  function modifica(id: number, valori: ValoriAttivita): Promise<string | null> {
    const servizioId = valori.servizioId ? Number(valori.servizioId) : null;
    const pacchettoId = Number(valori.pacchettoId);
    const prima = elenco.find((a) => a.id === id);
    const nomeServizio = servizioId && prima ? (new Map(siti[prima.clienteId] ?? []).get(servizioId) ?? null) : null;
    return new Promise((risolvi) => {
      startTransition(async () => {
        cambia({
          tipo: "modifica",
          id,
          campi: {
            pacchettoId,
            data: valori.data,
            descrizione: valori.descrizione.trim(),
            minuti: leggiTempo(valori.tempo) ?? 0,
            servizioId,
            nomeServizio,
          },
        });
        const esito = await modificaAttivita(id, pacchettoId, {
          data: valori.data,
          descrizione: valori.descrizione,
          tempo: valori.tempo,
          servizioId,
        }).catch(() => ({ errore: "Non salvata: riprova." }));
        risolvi(esito?.errore ?? null);
      });
    });
  }

  function elimina(id: number): Promise<string | null> {
    return new Promise((risolvi) => {
      startTransition(async () => {
        cambia({ tipo: "elimina", id });
        const esito = await eliminaAttivita(id).catch(() => ({ errore: "Non eliminata: riprova." }));
        risolvi(esito?.errore ?? null);
      });
    });
  }

  return (
    <>
      <div className="filtri">
        <select className="selezione" value={cliente} onChange={(e) => segnaCliente(e.target.value)} aria-label="Cliente">
          <option value="">Tutti i clienti</option>
          {clienti.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <select
          className="selezione"
          value={periodo}
          onChange={(e) => segnaPeriodo(e.target.value as Periodo)}
          aria-label="Periodo delle attività"
        >
          {Object.entries(PERIODI).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <div className="cifre compatte">
        <div className="cifra">
          <span className="etichetta">Ore rimaste</span>
          <span className="valore">{ore(conOre.reduce((t, p) => t + p.saldo.rimasti, 0))} h</span>
          <span className="nota">
            {conOre.length === 1 ? "in 1 pacchetto" : `in ${conOre.length} pacchetti`}
          </span>
        </div>
        <div className="cifra">
          <span className="etichetta">Fatte questo mese</span>
          <span className="valore">{ore(somma(questoMese))} h</span>
          <span className="nota">mese scorso {ore(somma(meseScorso))} h</span>
        </div>
        <div className="cifra">
          <span className="etichetta">In più, da fatturare</span>
          <span className="valore">{inPiu.length ? `${ore(inPiu.reduce((t, p) => t + p.saldo.inPiu, 0))} h` : "—"}</span>
          {inPiu.length ? <span className="nota">{inPiu.map((p) => p.nomeCliente).join(", ")}</span> : null}
        </div>
        <div className="cifra">
          <span className="etichetta">Da rivendere</span>
          <span className="valore">{rivendere.length || "—"}</span>
          {rivendere.length ? <span className="nota">{rivendere.map((p) => p.nomeCliente).join(", ")}</span> : null}
        </div>
      </div>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Pacchetti aperti · {aperti.length}</h2>
        </div>
        {aperti.length === 0 ? <p className="vuoto">Nessun pacchetto aperto.</p> : <TabellaPacchetti pacchetti={aperti} oggi={oggi} />}
        {chiusi.length > 0 ? (
          <details className="chiusi">
            <summary>Chiusi · {chiusi.length}</summary>
            <TabellaPacchetti pacchetti={chiusi} oggi={oggi} />
          </details>
        ) : null}
      </section>

      <section className="sezione">
        <div className="testa-sezione">
          <h2>Attività · {visibili.length}</h2>
          <span className="t2">{ore(somma(visibili))} h</span>
        </div>
        <ElencoAttivita
          key={`${cliente}-${periodo}`}
          attivita={visibili}
          prime={30}
          mostraCliente={!cliente}
          opzioni={(a) => ({ servizi: siti[a.clienteId] ?? [], pacchetti: pacchettiDi(a.clienteId, a.pacchettoId) })}
          modifica={modifica}
          elimina={elimina}
          vuoto={periodo ? "Nessuna attività in questo periodo." : "Nessuna attività."}
        />
      </section>
    </>
  );
}

function TabellaPacchetti({ pacchetti, oggi }: { pacchetti: readonly Pacchetto[]; oggi: string }) {
  return (
    <div className="tabella-contenitore">
      <table className="tabella a-elenco pacchetti">
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Pacchetto</th>
            <th className="num">Usate</th>
            <th className="num">Ore</th>
            <th>Scadenza</th>
            <th>Stato</th>
            <th>Ultima attività</th>
          </tr>
        </thead>
        <tbody>
          {pacchetti.map((p) => (
            <tr key={p.id}>
              <td className="principale">
                <Link href={`/clienti/${p.clienteId}`}>{p.nomeCliente}</Link>
              </td>
              <td data-etichetta="Pacchetto">
                <Link href={`/ore/${p.id}`} className="link">
                  {nomePacchetto(p)}
                </Link>
              </td>
              <td className="num solo-largo" data-etichetta="Usate">
                {ore(p.saldo.usati)} h
              </td>
              <td className="num">
                {p.saldo.inPiu > 0 ? <span className="nero">{ore(p.saldo.inPiu)} h in più</span> : `${ore(p.saldo.rimasti)} h rimaste`}
              </td>
              <td
                data-etichetta="Scadenza"
                className={!p.scadenza ? "vuota" : p.scadenza < oggi && !p.chiuso ? "rosso" : undefined}
              >
                {p.scadenza ? dataBreve(p.scadenza) : <span className="t3">—</span>}
              </td>
              <td data-etichetta="Stato">
                <StatoOre stato={p.saldo.stato} />
              </td>
              <td data-etichetta="Ultima attività" className="t2 solo-largo">
                {p.ultimaAttivita ? dataBreve(p.ultimaAttivita) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

