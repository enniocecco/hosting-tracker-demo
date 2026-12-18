"use client";

import { useRef, useState } from "react";

import { durata, leggiTempo, MASSIMO_MINUTI_ATTIVITA } from "@/lib/ore";

export interface ValoriAttivita {
  data: string;
  descrizione: string;
  tempo: string;
  /** "" nessuno, o l'id del servizio. */
  servizioId: string;
  /** "" il predefinito, o l'id del pacchetto. */
  pacchettoId: string;
}

type Opzione = readonly [number, string];

/** Il tempo letto, accanto al campo: si vede subito come l'app l'ha capito. */
function TempoLetto({ tempo }: { tempo: string }) {
  const minuti = leggiTempo(tempo);
  if (minuti === null) return null;
  if (Number.isNaN(minuti) || minuti <= 0) return <span className="tempo-letto">non capisco</span>;
  return <span className="tempo-letto">= {durata(minuti)}</span>;
}

/**
 * L'attività in una riga: data, cosa, quanto, su che sito. Invio salva. Dopo
 * «Aggiungi» il modulo si svuota subito e torna su «Cosa ho fatto», pronto per la
 * prossima; se il server rifiuta, quello che si era scritto torna nei campi.
 */
export function ModuloAttivita({
  iniziali,
  servizi,
  pacchetti,
  invia,
  pulsante = "Aggiungi",
  annulla,
  svuota = true,
  fuoco = false,
}: {
  iniziali: ValoriAttivita;
  servizi: readonly Opzione[];
  /** I pacchetti fra cui scegliere ("" = quello predefinito); con uno solo la scelta non si mostra. */
  pacchetti: readonly (readonly [string, string])[];
  /** Salva; restituisce il motivo se non va. */
  invia: (valori: ValoriAttivita) => Promise<string | null>;
  pulsante?: string;
  annulla?: () => void;
  /** Dopo il salvataggio il modulo si svuota (aggiunta) o resta com'è (modifica). */
  svuota?: boolean;
  fuoco?: boolean;
}) {
  const [valori, segnaValori] = useState(iniziali);
  const [errore, segnaErrore] = useState<string | null>(null);
  const [inCorso, segnaInCorso] = useState(false);
  const descrizione = useRef<HTMLInputElement>(null);
  const tempo = useRef<HTMLInputElement>(null);

  const cambia = (campo: keyof ValoriAttivita) => (e: { target: { value: string } }) =>
    segnaValori((v) => ({ ...v, [campo]: e.target.value }));

  async function salva() {
    segnaErrore(null);
    if (!valori.descrizione.trim()) {
      segnaErrore("Scrivi cosa hai fatto.");
      descrizione.current?.focus();
      return;
    }
    const minuti = leggiTempo(valori.tempo);
    if (minuti === null || Number.isNaN(minuti) || minuti <= 0 || minuti > MASSIMO_MINUTI_ATTIVITA) {
      segnaErrore(minuti === null ? "Scrivi quanto tempo: 1:30, 45 min, 1,5…" : "Tempo: scrivi per esempio 1:30, 45 min o 1,5.");
      tempo.current?.focus();
      return;
    }
    const inviati = valori;
    if (svuota) {
      // Pronto per la prossima: restano la data, il sito e il pacchetto.
      segnaValori((v) => ({ ...v, descrizione: "", tempo: "" }));
      descrizione.current?.focus();
    }
    segnaInCorso(true);
    const esito = await invia(inviati);
    segnaInCorso(false);
    if (esito) {
      segnaErrore(esito);
      if (svuota) segnaValori(inviati);
    }
  }

  return (
    <form
      className="modulo-attivita"
      onSubmit={(e) => {
        e.preventDefault();
        void salva();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && annulla) annulla();
      }}
    >
      <input
        type="date"
        className="campo data"
        aria-label="Data"
        required
        value={valori.data}
        onChange={cambia("data")}
      />
      <input
        ref={descrizione}
        className="campo cosa"
        aria-label="Cosa ho fatto"
        placeholder="Cosa ho fatto"
        autoComplete="off"
        enterKeyHint="next"
        autoFocus={fuoco}
        maxLength={500}
        value={valori.descrizione}
        onChange={cambia("descrizione")}
      />
      <span className="tempo">
        <input
          ref={tempo}
          className="campo"
          aria-label="Tempo"
          placeholder="Tempo: 1:30"
          autoComplete="off"
          enterKeyHint="done"
          value={valori.tempo}
          onChange={cambia("tempo")}
        />
        <TempoLetto tempo={valori.tempo} />
      </span>
      {servizi.length > 0 ? (
        <select className="selezione sito" aria-label="Sito o servizio" value={valori.servizioId} onChange={cambia("servizioId")}>
          <option value="">Sito: nessuno</option>
          {servizi.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
      ) : null}
      {pacchetti.length > 1 ? (
        <select className="selezione pacchetto" aria-label="Pacchetto" value={valori.pacchettoId} onChange={cambia("pacchettoId")}>
          {pacchetti.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
      ) : null}
      <span className="azioni-attivita">
        <button type="submit" className="pulsante primo" disabled={inCorso && !svuota}>
          {inCorso && !svuota ? "Salvo…" : pulsante}
        </button>
        {annulla ? (
          <button type="button" className="testuale" onClick={annulla}>
            Annulla
          </button>
        ) : null}
      </span>
      {errore ? (
        <p className="errore largo" role="alert">
          {errore}
        </p>
      ) : null}
    </form>
  );
}
