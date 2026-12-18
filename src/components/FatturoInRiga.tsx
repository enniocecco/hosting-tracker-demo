"use client";

import type { ServizioInElenco } from "@/db/dati";
import type { ImportoECiclo } from "@/lib/importi";
import { valePrezzo } from "@/lib/visibili";

import { LoFatturo } from "./gestione";
import { ImportoInRiga } from "./ImportoInRiga";

/**
 * «Lo fatturo» con l'importo da cambiare nella riga. «No» e «Compreso» restano
 * come sono: lì un prezzo non c'entra (lib/visibili), e non si cambia.
 */
export function FatturoInRiga({
  s,
  cambiato,
}: {
  s: Pick<
    ServizioInElenco,
    "id" | "nome" | "fatturazione" | "prezzoCentesimi" | "prezzoCiclo" | "nomeCompresoIn" | "tipoCompresoIn"
  >;
  cambiato?: (valore: ImportoECiclo) => void;
}) {
  if (!valePrezzo(s)) return <LoFatturo s={s} />;
  return (
    <ImportoInRiga
      id={s.id}
      campo="prezzo"
      centesimi={s.prezzoCentesimi}
      ciclo={s.prezzoCiclo}
      etichetta="Quanto fatturo"
      vuoto={
        s.fatturazione === "si" ? (
          <>
            Sì<span className="sotto">quanto?</span>
          </>
        ) : undefined
      }
      cambiato={cambiato}
    />
  );
}
