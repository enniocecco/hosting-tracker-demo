"use client";

import Link from "next/link";
import { useState } from "react";

import { salvaPacchetto } from "@/actions/ore";
import { Area, Campo, Selezione } from "@/components/campi";
import { Modulo } from "@/components/Modulo";
import type { PacchettoOre } from "@/db/schema";
import { dataBreve } from "@/lib/date";
import { euro, importoPerCampo } from "@/lib/importi";
import { ore } from "@/lib/ore";

type Opzione = readonly [number, string];

export interface FatturaDaScegliere {
  id: number;
  clienteId: number | null;
  numero: string | null;
  data: string;
  totale: number | null;
}

/** Il pacchetto ore: quante ore, a quanto, quando, fino a quando e con quale fattura. */
export function ModuloPacchetto({
  pacchetto: p,
  clienti,
  fatture,
  oggi,
  annullaHref,
  extra,
}: {
  pacchetto: Partial<PacchettoOre> & { id?: number };
  clienti: readonly Opzione[];
  fatture: readonly FatturaDaScegliere[];
  oggi: string;
  annullaHref: string;
  extra?: React.ReactNode;
}) {
  const [clienteId, segnaCliente] = useState(p.clienteId ? String(p.clienteId) : "");
  // Le fatture del cliente scelto: senza cliente non c'è niente da collegare.
  const sue = fatture
    .filter((f) => clienteId && f.clienteId === Number(clienteId))
    .map((f) => [f.id, `n. ${f.numero ?? "—"} del ${dataBreve(f.data)}${f.totale ? ` · ${euro(f.totale)}` : ""}`] as const);

  return (
    <Modulo
      azione={salvaPacchetto.bind(null, p.id ?? null)}
      pulsante={p.id ? "Salva le modifiche" : "Aggiungi il pacchetto"}
      annulla={
        <Link href={annullaHref} className="testuale">
          Annulla
        </Link>
      }
      extra={extra}
    >
      <div className="gruppo">
        <div className="righe-campi">
          <Selezione
            nome="clienteId"
            etichetta="Cliente"
            valore={p.clienteId}
            opzioni={clienti}
            vuota="Scegli…"
            obbligatorio
            cambia={segnaCliente}
          />
          <Campo
            nome="ore"
            etichetta="Ore comprate"
            valore={p.minuti ? ore(p.minuti) : ""}
            segnaposto="20"
            obbligatorio
          />
          <Campo
            nome="prezzoCentesimi"
            etichetta="Prezzo"
            valore={importoPerCampo(p.prezzoCentesimi)}
            segnaposto="800,00"
          />
          <Campo nome="acquistato" etichetta="Comprato il" tipo="date" valore={p.acquistato ?? oggi} obbligatorio />
          <Campo nome="scadenza" etichetta="Scade il" tipo="date" valore={p.scadenza} aiuto="Se non scade, lascia vuoto." />
          <Selezione
            key={clienteId}
            nome="fatturaId"
            etichetta="Fattura"
            valore={p.clienteId === Number(clienteId) ? p.fatturaId : null}
            opzioni={sue}
            vuota={sue.length ? "Nessuna" : "Nessuna fattura del cliente"}
          />
          <Area nome="note" etichetta="Note" valore={p.note} className="largo" />
        </div>
      </div>
    </Modulo>
  );
}
