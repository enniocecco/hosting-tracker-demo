import { dataValida } from "../date";

/**
 * Quello che arriva dalla fonte (`FonteFic`), già controllato.
 * Importi in euro, date `AAAA-MM-GG` o null, id di Fatture in Cloud.
 */

export interface ClienteFic {
  id: string;
  nome: string;
  partitaIva: string | null;
  codiceFiscale: string | null;
  email: string | null;
  telefono: string | null;
  indirizzo: string | null;
}

export interface RigaFic {
  descrizione: string;
  quantita: number;
  prezzoUnitario: number;
  importoNetto: number;
}

export interface FatturaFic {
  id: string;
  numero: string | null;
  data: string;
  cliente: {
    id: string | null;
    nome: string | null;
    partitaIva: string | null;
    codiceFiscale: string | null;
    email: string | null;
  } | null;
  totaleNetto: number;
  totaleLordo: number;
  incassata: boolean;
  dataIncasso: string | null;
  righe: RigaFic[];
}

function testo(valore: unknown): string | null {
  if (valore === null || valore === undefined) return null;
  const s = String(valore).trim();
  return s === "" ? null : s;
}

function numero(valore: unknown): number {
  const n = typeof valore === "number" ? valore : Number(valore);
  return Number.isFinite(n) ? n : 0;
}

function data(valore: unknown): string | null {
  return dataValida(valore) ? valore : null;
}

function oggetto(valore: unknown): Record<string, unknown> | null {
  return valore && typeof valore === "object" && !Array.isArray(valore)
    ? (valore as Record<string, unknown>)
    : null;
}

/** Legge la risposta con i clienti, scartando le voci senza id. */
export function leggiClienti(corpo: unknown): ClienteFic[] {
  const elenco = oggetto(corpo)?.clienti;
  if (!Array.isArray(elenco)) throw new Error("Risposta inattesa: manca l'elenco dei clienti.");
  const risultato: ClienteFic[] = [];
  for (const voce of elenco) {
    const c = oggetto(voce);
    const id = testo(c?.id);
    if (!c || !id) continue;
    risultato.push({
      id,
      nome: testo(c.nome) ?? `Cliente ${id}`,
      partitaIva: testo(c.partitaIva),
      codiceFiscale: testo(c.codiceFiscale),
      email: testo(c.email),
      telefono: testo(c.telefono),
      indirizzo: testo(c.indirizzo),
    });
  }
  return risultato;
}

/** Legge la risposta con le fatture, scartando le voci senza id o senza data. */
export function leggiFatture(corpo: unknown): FatturaFic[] {
  const elenco = oggetto(corpo)?.fatture;
  if (!Array.isArray(elenco)) throw new Error("Risposta inattesa: manca l'elenco delle fatture.");
  const risultato: FatturaFic[] = [];
  for (const voce of elenco) {
    const f = oggetto(voce);
    const id = testo(f?.id);
    const giorno = data(f?.data);
    if (!f || !id || !giorno) continue;
    const cliente = oggetto(f.cliente);
    const righe = Array.isArray(f.righe) ? f.righe : [];
    risultato.push({
      id,
      numero: testo(f.numero),
      data: giorno,
      cliente: cliente
        ? {
            id: testo(cliente.id),
            nome: testo(cliente.nome),
            partitaIva: testo(cliente.partitaIva),
            codiceFiscale: testo(cliente.codiceFiscale),
            email: testo(cliente.email),
          }
        : null,
      totaleNetto: numero(f.totaleNetto),
      totaleLordo: numero(f.totaleLordo),
      incassata: f.incassata === true,
      dataIncasso: data(f.dataIncasso),
      righe: righe.flatMap((r) => {
        const riga = oggetto(r);
        if (!riga) return [];
        return [
          {
            descrizione: testo(riga.descrizione) ?? "",
            quantita: riga.quantita === null || riga.quantita === undefined ? 1 : numero(riga.quantita),
            prezzoUnitario: numero(riga.prezzoUnitario),
            importoNetto: numero(riga.importoNetto),
          },
        ];
      }),
    });
  }
  return risultato;
}
