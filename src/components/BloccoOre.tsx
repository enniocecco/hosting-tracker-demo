"use client";

import Link from "next/link";
import { startTransition, useOptimistic } from "react";

import { aggiungiAttivita, eliminaAttivita, modificaAttivita } from "@/actions/ore";
import type { AttivitaInVista, PacchettoInVista } from "@/db/ore";
import { dataBreve, distanza } from "@/lib/date";
import { leggiTempo, nomePacchetto, ore, pacchettoPredefinito, saldo, STATI_PACCHETTO } from "@/lib/ore";

import { ElencoAttivita } from "./ElencoAttivita";
import { ModuloAttivita, type ValoriAttivita } from "./ModuloAttivita";

type Opzione = readonly [number, string];

export type Cambio =
  | { tipo: "aggiungi"; attivita: AttivitaInVista }
  | { tipo: "modifica"; id: number; campi: Partial<AttivitaInVista> }
  | { tipo: "elimina"; id: number };

export function applica(elenco: (AttivitaInVista & { inCorso?: boolean })[], cambio: Cambio) {
  if (cambio.tipo === "aggiungi") return [{ ...cambio.attivita, inCorso: true }, ...elenco];
  if (cambio.tipo === "elimina") return elenco.filter((a) => a.id !== cambio.id);
  return elenco.map((a) => (a.id === cambio.id ? { ...a, ...cambio.campi, inCorso: true } : a));
}

export const perData = (a: AttivitaInVista, b: AttivitaInVista) => b.data.localeCompare(a.data) || b.id - a.id;

/** Lo stato in parole. Rosso solo per lo scaduto, come nel resto dell'app. */
export function StatoOre({ stato }: { stato: keyof typeof STATI_PACCHETTO }) {
  if (stato === "scaduto") return <span className="rosso">Scaduto</span>;
  if (stato === "attivo" || stato === "chiuso") return <span className="t2">{STATI_PACCHETTO[stato]}</span>;
  return <span className="nero">{STATI_PACCHETTO[stato]}</span>;
}

/**
 * Le ore di un cliente: quante ne restano, in grande; sotto «Aggiungi attività» e
 * le attività del pacchetto. Un'attività aggiunta si vede subito e il saldo cambia
 * prima che il server risponda.
 *
 * Con `fisso` mostra un solo pacchetto (la sua pagina) e le attività vanno lì.
 */
export function BloccoOre({
  clienteId,
  pacchetti,
  attivita,
  servizi,
  oggi,
  fisso,
}: {
  clienteId: number;
  pacchetti: readonly PacchettoInVista[];
  attivita: readonly AttivitaInVista[];
  servizi: readonly Opzione[];
  oggi: string;
  fisso?: number;
}) {
  const [elenco, cambia] = useOptimistic(attivita as (AttivitaInVista & { inCorso?: boolean })[], applica);
  const usati = (p: { id: number }) => elenco.reduce((t, a) => (a.pacchettoId === p.id ? t + a.minuti : t), 0);
  const predefinito = pacchettoPredefinito(pacchetti, usati, oggi);
  const corrente = fisso !== undefined ? pacchetti.find((p) => p.id === fisso) : (predefinito ?? pacchetti.at(-1));
  if (!corrente) return null;
  const s = saldo(corrente, usati(corrente), oggi);
  const aperti = pacchetti.filter((p) => !p.chiuso || p.id === corrente.id);
  const altri = fisso !== undefined ? [] : pacchetti.filter((p) => p.id !== corrente.id).toReversed();
  const nomeServizio = new Map(servizi);

  // La scelta del pacchetto serve solo se un altro pacchetto aperto ha ancora ore:
  // si parte dal predefinito («in automatico»).
  const conOre = aperti.filter(
    (p) => p.id !== predefinito?.id && !p.chiuso && p.minuti - usati(p) > 0 && !(p.scadenza && p.scadenza < oggi),
  );
  const sceltaPacchetti: (readonly [string, string])[] =
    fisso !== undefined || conOre.length === 0
      ? []
      : [
          ["", predefinito ? `Pacchetto: ${nomePacchetto(predefinito)}` : "Pacchetto"],
          ...conOre.map((p) => [String(p.id), `Pacchetto: ${nomePacchetto(p)}`] as const),
        ];

  function aggiungi(valori: ValoriAttivita): Promise<string | null> {
    const scelto = fisso ?? (valori.pacchettoId ? Number(valori.pacchettoId) : null);
    const pacchettoId = scelto ?? predefinito?.id;
    if (!pacchettoId) return Promise.resolve("Il cliente non ha un pacchetto ore aperto: aggiungine uno.");
    const servizioId = valori.servizioId ? Number(valori.servizioId) : null;
    return new Promise((risolvi) => {
      startTransition(async () => {
        cambia({
          tipo: "aggiungi",
          attivita: {
            id: -Date.now(),
            pacchettoId,
            clienteId,
            nomeCliente: "",
            data: valori.data,
            descrizione: valori.descrizione.trim(),
            minuti: leggiTempo(valori.tempo) ?? 0,
            servizioId,
            nomeServizio: servizioId ? (nomeServizio.get(servizioId) ?? null) : null,
          },
        });
        const esito = await aggiungiAttivita(clienteId, scelto, {
          data: valori.data,
          descrizione: valori.descrizione,
          tempo: valori.tempo,
          servizioId,
        }).catch(() => ({ errore: "Non salvata: controlla la connessione e riprova." }));
        risolvi("errore" in esito ? esito.errore : null);
      });
    });
  }

  function modifica(id: number, valori: ValoriAttivita): Promise<string | null> {
    const servizioId = valori.servizioId ? Number(valori.servizioId) : null;
    const pacchettoId = Number(valori.pacchettoId);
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
            nomeServizio: servizioId ? (nomeServizio.get(servizioId) ?? null) : null,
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

  const delPacchetto = elenco.filter((a) => a.pacchettoId === corrente.id).sort(perData);
  const opzioniPacchetti = aperti.map((p) => [p.id, nomePacchetto(p)] as const);
  const percentuale = Math.min(100, Math.round((s.usati / corrente.minuti) * 100));

  return (
    <section className="blocco-ore" aria-label="Pacchetto ore">
      <div className="saldo-ore">
        <div>
          <span className="etichetta">{fisso !== undefined ? "Ore" : "Pacchetto ore"}</span>
          <p className="valore-ore">
            <span className="grande">{ore(Math.max(0, s.rimasti))} h</span> rimaste su {ore(corrente.minuti)}
            {s.inPiu > 0 ? <span className="nero"> · {ore(s.inPiu)} h in più, da fatturare</span> : null}
          </p>
          <p className="sotto-ore">
            {fisso === undefined ? (
              <>
                <Link href={`/ore/${corrente.id}`} className="link">
                  {nomePacchetto(corrente)}
                </Link>
                {" · "}
              </>
            ) : null}
            usate {ore(s.usati)} h
            {corrente.scadenza ? (
              <>
                {" · "}
                {corrente.scadenza < oggi ? "scaduto il" : "scade il"} {dataBreve(corrente.scadenza)}
                {corrente.scadenza >= oggi ? ` (${distanza(oggi, corrente.scadenza)})` : ""}
              </>
            ) : null}
            {" · "}
            <StatoOre stato={s.stato} />
          </p>
          <span className="barra-ore" aria-hidden>
            <span style={{ width: `${percentuale}%` }} />
          </span>
        </div>
        <div className="azioni">
          <Link href={`/ore/${corrente.id}/riepilogo`} className="link">
            Riepilogo per il cliente
          </Link>
          {fisso === undefined ? (
            <Link href={`/ore/nuovo?cliente=${clienteId}`} className="link">
              Nuovo pacchetto
            </Link>
          ) : null}
        </div>
      </div>

      {corrente.chiuso ? null : (
        <ModuloAttivita
          iniziali={{ data: oggi, descrizione: "", tempo: "", servizioId: "", pacchettoId: "" }}
          servizi={servizi}
          pacchetti={sceltaPacchetti}
          invia={aggiungi}
        />
      )}

      <ElencoAttivita
        attivita={delPacchetto}
        prime={fisso === undefined ? 8 : 15}
        opzioni={() => ({ servizi, pacchetti: opzioniPacchetti })}
        modifica={modifica}
        elimina={elimina}
        vuoto="Ancora nessuna attività in questo pacchetto."
      />

      {altri.length > 0 ? (
        <p className="altri-pacchetti t2">
          Altri pacchetti:{" "}
          {altri.map((p, i) => {
            const sp = saldo(p, usati(p), oggi);
            return (
              <span key={p.id}>
                {i > 0 ? " · " : ""}
                <Link href={`/ore/${p.id}`} className="link">
                  {nomePacchetto(p)}
                </Link>{" "}
                {STATI_PACCHETTO[sp.stato].toLowerCase()}
                {sp.inPiu > 0 ? `, ${ore(sp.inPiu)} h in più` : sp.stato !== "chiuso" && sp.rimasti > 0 ? `, ${ore(sp.rimasti)} h rimaste` : ""}
              </span>
            );
          })}
        </p>
      ) : null}
    </section>
  );
}
