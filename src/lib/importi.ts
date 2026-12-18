import type { Ciclo } from "@/db/schema";

import { MESI_CICLO } from "./date";

/** Importo di un ciclo riportato all'anno. Le spese una tantum non si ripetono: zero. */
export function annuo(centesimi: number | null | undefined, ciclo: Ciclo | null | undefined): number {
  if (!centesimi || !ciclo) return 0;
  const mesi = MESI_CICLO[ciclo];
  if (mesi === null) return 0;
  return Math.round((centesimi * 12) / mesi);
}

export interface VoceImporti {
  costoCentesimi: number | null;
  costoCiclo: Ciclo | null;
  prezzoCentesimi?: number | null;
  prezzoCiclo?: Ciclo | null;
}

export interface Totali {
  /** Quanto incassa l'utente in un anno. */
  ricavi: number;
  /** Quanto paga l'utente in un anno. */
  costi: number;
  margine: number;
}

/** Ricavi, costi e margine annui di un insieme di servizi e server già filtrati. */
export function totaliAnnui(voci: readonly VoceImporti[]): Totali {
  let ricavi = 0;
  let costi = 0;
  for (const voce of voci) {
    ricavi += annuo(voce.prezzoCentesimi, voce.prezzoCiclo);
    costi += annuo(voce.costoCentesimi, voce.costoCiclo);
  }
  return { ricavi, costi, margine: ricavi - costi };
}

const formatoEuro = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  // In italiano le migliaia di 4 cifre non si separano: in colonna però si leggono meglio.
  useGrouping: "always",
});

const formatoEuroTondo = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  useGrouping: "always",
});

/** `1.234,50 €` */
export function euro(centesimi: number | null | undefined): string {
  if (centesimi === null || centesimi === undefined) return "—";
  return formatoEuro.format(centesimi / 100);
}

/** `1.235 €`: per i numeri grandi in cima alle pagine. */
export function euroTondo(centesimi: number): string {
  return formatoEuroTondo.format(Math.round(centesimi / 100));
}

/** Da euro (numero dell'API) a centesimi interi, senza gli errori dei decimali. */
export function inCentesimi(euro: number | null | undefined): number {
  if (euro === null || euro === undefined || !Number.isFinite(euro)) return 0;
  return Math.round(euro * 100);
}

/**
 * Legge un importo scritto a mano: `12,50`, `1.200`, `1.200,00`, `€ 9.90`.
 * Restituisce i centesimi, `null` se il campo è vuoto, `NaN` se non si capisce.
 */
export function leggiImporto(testo: string | null | undefined): number | null {
  const pulito = (testo ?? "").replace(/[€\s]/g, "");
  if (pulito === "") return null;
  let numero = pulito;
  if (numero.includes(",")) {
    // Formato italiano: i punti separano le migliaia, la virgola i decimali.
    numero = numero.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(numero)) {
    numero = numero.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(numero)) return Number.NaN;
  return Math.round(Number(numero) * 100);
}

/** Centesimi da rimettere in un campo del modulo: `12,50`. */
export function importoPerCampo(centesimi: number | null | undefined): string {
  if (centesimi === null || centesimi === undefined) return "";
  return (centesimi / 100).toFixed(2).replace(".", ",");
}

/** Spazio disco: `850 MB`, `12,4 GB`. */
export function spazio(mb: number | null | undefined): string {
  if (mb === null || mb === undefined) return "—";
  if (mb < 1024) return `${mb} MB`;
  const gb = mb / 1024;
  return `${gb.toLocaleString("it-IT", { maximumFractionDigits: gb < 100 ? 1 : 0 })} GB`;
}

/** I cicli ammessi, senza importare lo schema del database (serve anche nel browser). */
const CICLI_AMMESSI = Object.keys(MESI_CICLO) as Ciclo[];

export type ImportoECiclo = { centesimi: number | null; ciclo: Ciclo | null };

/**
 * Importo e ogni quanto come si salvano, da un campo scritto a mano e da una scelta.
 * Senza importo il ciclo non conta; con l'importo e senza ciclo vale «annuale».
 * Restituisce il motivo, da mostrare così com'è, se l'importo non si capisce.
 */
export function importoECiclo(testo: string, ciclo: string | null | undefined): ImportoECiclo | { errore: string } {
  const centesimi = leggiImporto(testo);
  if (centesimi !== null && Number.isNaN(centesimi)) return { errore: "Scrivi un importo come 150 o 1.500,50." };
  if (centesimi !== null && centesimi < 0) return { errore: "L'importo non può essere negativo." };
  if (ciclo && !(CICLI_AMMESSI as string[]).includes(ciclo)) return { errore: "Ogni quanto: scelta non valida." };
  if (centesimi === null) return { centesimi: null, ciclo: null };
  return { centesimi, ciclo: (ciclo as Ciclo | null | undefined) || "annuale" };
}
