import type { Ciclo, StatoServizio } from "@/db/schema";
import { dataBreve, distanza } from "@/lib/date";
import { CICLI, STATI_SERVIZIO } from "@/lib/etichette";
import { euro } from "@/lib/importi";

/** Lo stato in parole. Rosso solo per lo scaduto: è l'unico rosso dell'app. */
export function Stato({ stato }: { stato: StatoServizio }) {
  if (stato === "scaduto") return <span className="rosso">Scaduto</span>;
  if (stato === "da_rinnovare") return <span>Da rinnovare</span>;
  return <span className="t2">{STATI_SERVIZIO[stato]}</span>;
}

/**
 * `12/03/2027`, e sotto quanto manca. Una data passata è rossa (scaduto), tranne con
 * `neutra`: per una fattura da fare il rosso non vale, non è una scadenza.
 */
export function Scadenza({
  data,
  oggi,
  stato,
  neutra = false,
}: {
  data: string | null;
  oggi: string;
  stato?: StatoServizio;
  neutra?: boolean;
}) {
  if (!data) return <span className="t3">—</span>;
  const passata = data < oggi && stato !== "disdetto" && !neutra;
  return (
    <span className="nowrap">
      <span className={passata ? "rosso" : undefined}>{dataBreve(data)}</span>
      {stato !== "disdetto" ? <span className="sotto">{distanza(oggi, data)}</span> : null}
    </span>
  );
}

export function Importo({ centesimi, ciclo }: { centesimi: number | null; ciclo: Ciclo | null }) {
  if (centesimi === null) return <span className="t3">—</span>;
  return (
    <span className="nowrap">
      {euro(centesimi)}
      {ciclo ? <span className="sotto">{CICLI[ciclo]}</span> : null}
    </span>
  );
}

export function DaVerificare({ si }: { si: boolean }) {
  return si ? <span className="segno-verifica">da verificare</span> : null;
}
