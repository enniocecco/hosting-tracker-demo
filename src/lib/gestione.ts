import type { Ciclo, Fatturazione, Pagatore, Parte, StatoServizio, TipoServizio } from "@/db/schema";

import { aggiungiCiclo, aggiungiGiorni, dataBreve } from "./date";
import { dominiNellaRiga } from "./fic/ricava";
import { annuo } from "./importi";
import { valeCosto, valePrezzo } from "./visibili";

/*
 * Chi gestisce un servizio, chi paga, se e quando si fattura: i calcoli comuni a
 * tutte le pagine. Un campo vuoto (`null`) vuol dire «da verificare».
 */

/** Quanti giorni prima la prossima fattura si segnala come vicina. */
export const PREAVVISO_FATTURA = 30;

export interface VoceFattura {
  stato: StatoServizio;
  fatturazione: Fatturazione | null;
  prossimaFattura: string | null;
  prezzoCiclo: Ciclo | null;
  /** Dalla fattura collegata più recente. */
  ultimaFattura: string | null;
}

/**
 * - `da_fatturare`: la data della prossima fattura è oggi o è passata;
 * - `presto`: arriva entro 30 giorni;
 * - `fermo`: non si fattura da almeno due cicli (per un servizio annuale, da due anni):
 *   forse non si fattura più, va controllato prima di fatturarlo;
 * - `ok`: più avanti. `null` se non lo fatturo, o non si sa.
 */
export type StatoFattura = "da_fatturare" | "presto" | "fermo" | "ok";

export function statoFattura(v: VoceFattura, oggi: string): StatoFattura | null {
  if (v.stato === "disdetto" || v.fatturazione !== "si" || !v.prossimaFattura) return null;
  if (v.prossimaFattura > oggi) {
    return v.prossimaFattura <= aggiungiGiorni(oggi, PREAVVISO_FATTURA) ? "presto" : "ok";
  }
  const base = v.ultimaFattura ?? v.prossimaFattura;
  const ciclo = v.prezzoCiclo && v.prezzoCiclo !== "una_tantum" ? v.prezzoCiclo : "annuale";
  return aggiungiCiclo(base, ciclo, 2) < oggi ? "fermo" : "da_fatturare";
}

export interface VoceTotale {
  stato: StatoServizio;
  statoVero?: StatoServizio;
  fatturazione: Fatturazione | null;
  prezzoCentesimi: number | null;
  prezzoCiclo: Ciclo | null;
  clienteInterno?: boolean | null;
}

/**
 * Quanto fatturo in un anno: i servizi attivi con un prezzo, tranne quelli che non
 * fatturo, quelli compresi in un altro e quelli miei. Finché un servizio è da
 * verificare conta il prezzo scritto.
 */
export function fatturoAllAnno(voci: readonly VoceTotale[]): number {
  let totale = 0;
  for (const v of voci) {
    if ((v.statoVero ?? v.stato) === "disdetto" || v.clienteInterno) continue;
    if (!valePrezzo(v)) continue;
    totale += annuo(v.prezzoCentesimi, v.prezzoCiclo);
  }
  return totale;
}

export interface VoceCosto {
  stato: StatoServizio;
  statoVero?: StatoServizio;
  pagaFornitore: Pagatore | null;
  costoCentesimi: number | null;
  costoCiclo: Ciclo | null;
}

/** Quanto mi costano in un anno i servizi attivi: non conta il costo di quelli che paga il cliente, o nessuno. */
export function costoAllAnno(voci: readonly VoceCosto[]): number {
  let totale = 0;
  for (const v of voci) {
    if ((v.statoVero ?? v.stato) === "disdetto" || !valeCosto(v)) continue;
    totale += annuo(v.costoCentesimi, v.costoCiclo);
  }
  return totale;
}

/** Il costo manca e serve: il fornitore lo pago io, o non si sa ancora chi lo paga. */
export function costoDaInserire(v: Pick<VoceCosto, "pagaFornitore" | "costoCentesimi">): boolean {
  return v.costoCentesimi === null && valeCosto(v);
}

export interface VoceControllo extends VoceFattura {
  tipo: TipoServizio;
  clienteId: number | null;
  gestione: Parte | null;
  pagaFornitore: Pagatore | null;
  prezzoCentesimi: number | null;
  compresoInId: number | null;
}

/** Le domande che nelle tabelle si vedono già come «—» nella loro colonna. */
export const DOMANDE_IN_COLONNA = new Set(["Chi lo gestisce?", "Lo fatturo?"]);

/** Cosa c'è da controllare, dal più importante. Vuoto per i disdetti. */
export function controlli(v: VoceControllo, oggi: string): string[] {
  if (v.stato === "disdetto") return [];
  const elenco: string[] = [];
  if (v.clienteId === null) elenco.push("Senza cliente");
  if (v.gestione === null) elenco.push("Chi lo gestisce?");
  if (v.fatturazione === null) elenco.push("Lo fatturo?");
  if (v.fatturazione === "si" && v.prezzoCentesimi === null) elenco.push("Quanto lo fatturo?");
  if (v.fatturazione === "si" && !v.prossimaFattura) elenco.push("Quando lo fatturo?");
  if (statoFattura(v, oggi) === "fermo") {
    elenco.push(`Non fatturato dal ${(v.ultimaFattura ?? v.prossimaFattura ?? "").slice(0, 4)}`);
  }
  if (v.fatturazione === "compreso" && v.compresoInId === null) elenco.push("Compreso in cosa?");
  if (v.tipo === "dominio" && v.gestione !== null && v.pagaFornitore === null) elenco.push("Chi paga il rinnovo?");
  return elenco;
}

/**
 * Il sito a cui appartiene un servizio: il primo dominio nel nome, senza sottodomini
 * («archivio.esempio.it» → «esempio.it»).
 */
export function sitoDi(nome: string): string | null {
  const dominio = dominiNellaRiga(nome)[0];
  return dominio ? dominio.split(".").slice(-2).join(".") : null;
}

/** Contesto per le proposte della coda: cose che l'app sa già. */
export interface Contesto {
  tipo: TipoServizio;
  /** Ha righe di fattura collegate. */
  haFatture: boolean;
  /** Sta su un server dell'utente (un server senza cliente). */
  serverMio: boolean;
  /** Sta su un server di un cliente. */
  serverDelCliente: boolean;
  /** Il registrar o il fornitore, se l'utente ci ha un account. */
  fornitoreMioAccount: string | null;
}

export interface Proposta<T extends string> {
  valore: T | null;
  /** Da dove viene: «lo fatturi tu», «server tuo»… vuoto se l'ha scelto l'utente. */
  daDove: string | null;
  /** Ipotesi da confermare, non un dato certo. */
  ipotesi: boolean;
}

interface Attuale {
  gestione: Parte | null;
  account: Parte | null;
  pagaFornitore: Pagatore | null;
  fatturazione: Fatturazione | null;
}

function scegli<T extends string>(attuale: T | null, ipotesi: readonly (Proposta<T> | null)[]): Proposta<T> {
  const prima = ipotesi.find((p): p is Proposta<T> => p !== null && p.valore !== null) ?? null;
  if (attuale !== null) {
    // Già scelto: si dice da dove viene solo se coincide con quello che l'app saprebbe da sola.
    return { valore: attuale, daDove: prima?.valore === attuale && !prima.ipotesi ? prima.daDove : null, ipotesi: false };
  }
  return prima ?? { valore: null, daDove: null, ipotesi: false };
}

const certa = <T extends string>(valore: T, daDove: string): Proposta<T> => ({ valore, daDove, ipotesi: false });
const ipotesi = <T extends string>(valore: T, daDove: string): Proposta<T> => ({ valore, daDove, ipotesi: true });

/** Le scelte già premute nella coda: quelle salvate, altrimenti quelle che l'app sa o propone. */
export function proposte(v: Attuale, c: Contesto) {
  const dominio = c.tipo === "dominio";
  return {
    gestione: scegli<Parte>(v.gestione, [
      c.haFatture ? certa("io", "lo fatturi tu") : null,
      c.serverMio ? certa("io", "server tuo") : null,
      c.serverDelCliente ? ipotesi("io", "proposta: sito sul server del cliente") : null,
    ]),
    account: scegli<Parte>(v.account, [
      c.serverMio ? certa("io", "server tuo") : null,
      c.fornitoreMioAccount ? ipotesi("io", `proposta: hai un account ${c.fornitoreMioAccount}`) : null,
      c.serverDelCliente ? ipotesi("cliente", "proposta: server del cliente") : null,
    ]),
    pagaFornitore: scegli<Pagatore>(v.pagaFornitore, [
      c.serverMio ? certa("io", "server tuo") : null,
      dominio && c.haFatture ? ipotesi("io", "proposta: lo fatturi tu") : null,
      c.serverDelCliente ? ipotesi("cliente", "proposta: server del cliente") : null,
    ]),
    fatturazione: scegli<Fatturazione>(v.fatturazione, [c.haFatture ? certa("si", "dalle fatture") : null]),
  };
}

/** «da fatturare dal 10/05/2025», «15/01/2027»: la prossima fattura in parole. */
export function prossimaInParole(v: VoceFattura, oggi: string): string | null {
  const stato = statoFattura(v, oggi);
  if (!stato || !v.prossimaFattura) return null;
  if (stato === "da_fatturare") return `da fatturare dal ${dataBreve(v.prossimaFattura)}`;
  if (stato === "fermo") return `non fatturato dal ${(v.ultimaFattura ?? v.prossimaFattura).slice(0, 4)}`;
  return dataBreve(v.prossimaFattura);
}

const FORME = /\b(s\.?r\.?l\.?s?|s\.?n\.?c\.?|s\.?a\.?s\.?|s\.?p\.?a\.?|soc(ietà)?|coop(erativa)?|di|e|ditta|studio)\b/g;

function soloLettere(testo: string): string {
  return testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(FORME, " ")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Un cliente dal nome simile al dominio: «hotelbelvedereallago.it» → «Hotel Belvedere al Lago srl».
 * Solo se ce n'è uno: con due o più non si propone niente.
 */
export function clienteSimile<C extends { id: number; nome: string }>(
  nomeServizio: string,
  clienti: readonly C[],
): C | null {
  const sito = sitoDi(nomeServizio);
  if (!sito) return null;
  const etichetta = soloLettere(sito.split(".").slice(0, -1).join(""));
  if (etichetta.length < 5) return null;
  const trovati = clienti.filter((c) => {
    const nome = soloLettere(c.nome);
    return nome.length >= 5 && (etichetta.includes(nome) || nome.includes(etichetta));
  });
  return trovati.length === 1 ? trovati[0] : null;
}
