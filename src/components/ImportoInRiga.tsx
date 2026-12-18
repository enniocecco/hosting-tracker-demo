"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { cambiaImporto } from "@/actions/servizi";
import type { Ciclo } from "@/db/schema";
import { CICLI, NOMI_CICLI, voci } from "@/lib/etichette";
import { euro, importoECiclo, importoPerCampo, type ImportoECiclo } from "@/lib/importi";

/**
 * Un importo con il suo «ogni quanto», da cambiare lì nella riga: clic sull'importo
 * o sul ciclo, Invio o uscita dal campo salva, Esc annulla. Si vede subito il valore
 * nuovo; se il server rifiuta torna quello di prima.
 */
export function ImportoInRiga({
  id,
  campo,
  centesimi,
  ciclo,
  etichetta,
  vuoto,
  cambiato,
}: {
  id: number;
  campo: "prezzo" | "costo";
  centesimi: number | null;
  ciclo: Ciclo | null;
  /** «Quanto fatturo», «Costo per me»: per chi legge con lo screen reader. */
  etichetta: string;
  /** Cosa si legge quando l'importo manca. */
  vuoto?: ReactNode;
  /** Avvisa la tabella, che ricalcola i totali senza aspettare il server. */
  cambiato?: (valore: ImportoECiclo) => void;
}) {
  const [modo, segnaModo] = useState<"vedo" | "importo" | "ciclo">("vedo");
  const [mostrato, segnaMostrato] = useState<ImportoECiclo | null>(null);
  const [errore, segnaErrore] = useState<string | null>(null);
  const [, avvia] = useTransition();
  const selezione = useRef<HTMLSelectElement>(null);
  // Invio ed Esc chiudono il campo: l'uscita dal campo che segue non deve salvare di nuovo.
  const chiuso = useRef(false);

  function apri(nuovo: "importo" | "ciclo") {
    chiuso.current = false;
    segnaModo(nuovo);
  }

  // Arrivati i dati nuovi dal server, vale di nuovo quello che dice lui.
  const [arrivato, segnaArrivato] = useState({ centesimi, ciclo });
  if (arrivato.centesimi !== centesimi || arrivato.ciclo !== ciclo) {
    segnaArrivato({ centesimi, ciclo });
    segnaMostrato(null);
  }

  useEffect(() => {
    if (modo !== "ciclo") return;
    try {
      selezione.current?.showPicker?.();
    } catch {
      // Non tutti i browser aprono la tendina da soli: resta col fuoco.
    }
  }, [modo]);

  const attuale: ImportoECiclo = mostrato ?? { centesimi, ciclo };

  function salva(nuovo: ImportoECiclo) {
    segnaModo("vedo");
    if (nuovo.centesimi === attuale.centesimi && nuovo.ciclo === attuale.ciclo) return;
    const prima = attuale;
    segnaErrore(null);
    segnaMostrato(nuovo);
    cambiato?.(nuovo);
    avvia(async () => {
      const esito = await cambiaImporto(id, campo, nuovo.centesimi, nuovo.ciclo).catch(() => ({
        errore: "Non salvato: riprova.",
      }));
      if (esito?.errore) {
        segnaMostrato(prima);
        cambiato?.(prima);
        segnaErrore(esito.errore);
      }
    });
  }

  function confermaImporto(testo: string) {
    if (chiuso.current) return true;
    const letto = importoECiclo(testo, attuale.ciclo);
    if ("errore" in letto) {
      segnaErrore(letto.errore);
      return false;
    }
    chiuso.current = true;
    salva(letto);
    return true;
  }

  if (modo === "importo") {
    return (
      <span className="in-riga-modifica">
        <input
          className="campo piccolo"
          inputMode="decimal"
          autoFocus
          aria-label={etichetta}
          defaultValue={importoPerCampo(attuale.centesimi)}
          placeholder="0,00"
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              confermaImporto(e.currentTarget.value);
            } else if (e.key === "Escape") {
              chiuso.current = true;
              segnaErrore(null);
              segnaModo("vedo");
            }
          }}
          onBlur={(e) => {
            if (!confermaImporto(e.currentTarget.value)) segnaModo("vedo");
          }}
        />
        {errore ? <span className="sotto errore">{errore}</span> : null}
      </span>
    );
  }

  if (modo === "ciclo") {
    return (
      <span className="in-riga-modifica">
        <span className="nowrap">{euro(attuale.centesimi)}</span>
        <select
          ref={selezione}
          className="selezione piccola"
          autoFocus
          aria-label={`${etichetta}: ogni quanto`}
          defaultValue={attuale.ciclo ?? "annuale"}
          onChange={(e) => {
            chiuso.current = true;
            salva({ centesimi: attuale.centesimi, ciclo: e.target.value as Ciclo });
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              chiuso.current = true;
              segnaModo("vedo");
            }
          }}
          onBlur={() => segnaModo("vedo")}
        >
          {voci(NOMI_CICLI).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </span>
    );
  }

  return (
    <span className="nowrap in-riga">
      <button
        type="button"
        className="in-riga-valore"
        title={`Cambia: ${etichetta.toLowerCase()}`}
        aria-label={`${etichetta}: ${attuale.centesimi === null ? "da scrivere" : euro(attuale.centesimi)}. Cambia`}
        onClick={() => apri("importo")}
      >
        {attuale.centesimi === null ? (vuoto ?? <span className="t3">—</span>) : euro(attuale.centesimi)}
      </button>
      {attuale.centesimi !== null ? (
        <button
          type="button"
          className="in-riga-valore sotto"
          aria-label={`${etichetta}, ogni quanto: ${attuale.ciclo ? CICLI[attuale.ciclo] : "da scegliere"}. Cambia`}
          onClick={() => apri("ciclo")}
        >
          {attuale.ciclo ? CICLI[attuale.ciclo] : "ogni quanto?"}
        </button>
      ) : null}
      {errore ? <span className="sotto errore">{errore}</span> : null}
    </span>
  );
}
