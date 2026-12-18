import type { Ciclo, StatoServizio } from "@/db/schema";

import { aggiungiCiclo, aggiungiGiorni, giorniTra, MESI_CICLO } from "./date";

/** Quanti giorni prima della scadenza un servizio diventa «da rinnovare». */
export const PREAVVISO_GIORNI = 30;

export interface VoceScadenza {
  stato: StatoServizio;
  prossimoRinnovo: string | null;
  rinnovoAutomatico: boolean;
  /** Il ciclo con cui si rinnova: quello del costo, altrimenti quello del prezzo. */
  costoCiclo?: Ciclo | null;
  prezzoCiclo?: Ciclo | null;
}

/** Senza un ciclo scritto, chi si rinnova da solo lo fa ogni anno (domini, hosting). */
function cicloRinnovo(voce: VoceScadenza): Ciclo | null {
  const ciclo = voce.costoCiclo ?? voce.prezzoCiclo ?? null;
  if (!ciclo) return voce.rinnovoAutomatico ? "annuale" : null;
  return MESI_CICLO[ciclo] !== null ? ciclo : null;
}

/**
 * La prossima scadenza vera.
 *
 * Con il rinnovo automatico una data passata vuol dire che il servizio si è già
 * rinnovato: si va avanti di un ciclo alla volta fino a oggi o dopo. Senza, la
 * data resta quella scritta, anche se passata: è scaduto.
 */
export function prossimaScadenza(voce: VoceScadenza, oggi: string): string | null {
  const data = voce.prossimoRinnovo;
  if (!data || voce.stato === "disdetto") return data;
  const ciclo = cicloRinnovo(voce);
  if (!voce.rinnovoAutomatico || !ciclo || data >= oggi) return data;

  const mesi = MESI_CICLO[ciclo]!;
  // Salta subito vicino a oggi, poi un ciclo alla volta.
  const cicliPassati = Math.max(0, Math.floor(giorniTra(data, oggi) / (mesi * 31)));
  let prossima = aggiungiCiclo(data, ciclo, cicliPassati);
  while (prossima < oggi) prossima = aggiungiCiclo(prossima, ciclo);
  return prossima;
}

/**
 * Lo stato da mostrare. Quello scritto vale per «disdetto» e quando non c'è una data;
 * altrimenti decide la data: passata è scaduto, entro 30 giorni è da rinnovare.
 */
export function statoEffettivo(voce: VoceScadenza, oggi: string): StatoServizio {
  if (voce.stato === "disdetto") return "disdetto";
  const scadenza = prossimaScadenza(voce, oggi);
  if (!scadenza) return voce.stato;
  if (scadenza < oggi) return "scaduto";
  if (scadenza <= aggiungiGiorni(oggi, PREAVVISO_GIORNI)) return "da_rinnovare";
  return voce.stato === "scaduto" ? "attivo" : voce.stato;
}

export type Fascia = "scaduti" | "30" | "60" | "90" | "oltre" | "senza_data" | "disdetti";

/** In che fascia cade una scadenza: già passata, entro 30, 60, 90 giorni, oltre. */
export function fascia(voce: VoceScadenza, oggi: string): Fascia {
  if (voce.stato === "disdetto") return "disdetti";
  const scadenza = prossimaScadenza(voce, oggi);
  if (!scadenza) return voce.stato === "scaduto" ? "scaduti" : "senza_data";
  const giorni = giorniTra(oggi, scadenza);
  if (giorni < 0) return "scaduti";
  if (giorni <= 30) return "30";
  if (giorni <= 60) return "60";
  if (giorni <= 90) return "90";
  return "oltre";
}

/** Raggruppa per fascia, ognuna ordinata dalla scadenza più vicina. */
export function perFascia<T extends VoceScadenza>(voci: readonly T[], oggi: string) {
  const gruppi: Record<Fascia, { voce: T; scadenza: string | null }[]> = {
    scaduti: [],
    "30": [],
    "60": [],
    "90": [],
    oltre: [],
    senza_data: [],
    disdetti: [],
  };
  for (const voce of voci) {
    gruppi[fascia(voce, oggi)].push({ voce, scadenza: prossimaScadenza(voce, oggi) });
  }
  for (const elenco of Object.values(gruppi)) {
    elenco.sort((a, b) => (a.scadenza ?? "9999").localeCompare(b.scadenza ?? "9999"));
  }
  return gruppi;
}
