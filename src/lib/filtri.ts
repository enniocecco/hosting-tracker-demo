import type { Servizio, StatoServizio } from "@/db/schema";

import { aggiungiGiorni } from "./date";
import type { StatoFattura } from "./gestione";

/** I filtri della tabella dei servizi: gli stessi nella pagina e nel CSV. */
export interface FiltriServizi {
  tipo: string;
  cliente: string;
  fornitore: string;
  server: string;
  stato: string;
  entro: string;
  verifica: string;
  /** io, cliente, altri, oppure «nessuno» (da verificare). */
  gestione: string;
  /** si, no, compreso, «nessuno» (da verificare), oppure da_fatturare, presto, fermo. */
  fattura: string;
  q: string;
}

export const FILTRI_VUOTI: FiltriServizi = {
  tipo: "",
  cliente: "",
  fornitore: "",
  server: "",
  stato: "",
  entro: "",
  verifica: "",
  gestione: "",
  fattura: "",
  q: "",
};

type Parametri = Record<string, string | string[] | undefined> | URLSearchParams;

export function leggiFiltri(parametri: Parametri): FiltriServizi {
  const prendi = (nome: string): string => {
    const v = parametri instanceof URLSearchParams ? parametri.get(nome) : parametri[nome];
    return (Array.isArray(v) ? v[0] : v)?.slice(0, 200) ?? "";
  };
  return Object.fromEntries(Object.keys(FILTRI_VUOTI).map((k) => [k, prendi(k)])) as unknown as FiltriServizi;
}

export function filtriInQuery(filtri: FiltriServizi): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filtri)) if (v) p.set(k, v);
  const testo = p.toString();
  return testo ? `?${testo}` : "";
}

export type ServizioFiltrabile = Pick<
  Servizio,
  | "tipo"
  | "clienteId"
  | "fornitoreId"
  | "registrarId"
  | "serverId"
  | "daVerificare"
  | "nome"
  | "note"
  | "ipSito"
  | "utenteServer"
  | "gestione"
  | "fatturazione"
> & {
  nomeCliente: string | null;
  scadenza: string | null;
  statoVero: StatoServizio;
  fattura: StatoFattura | null;
};

const STATI_FATTURA = new Set(["da_fatturare", "presto", "fermo"]);

function normalizza(testo: string): string {
  return testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function filtraServizi<T extends ServizioFiltrabile>(elenco: readonly T[], f: FiltriServizi, oggi: string): T[] {
  const parole = normalizza(f.q).split(/\s+/).filter(Boolean);
  const limite = /^\d+$/.test(f.entro) ? aggiungiGiorni(oggi, Number(f.entro)) : null;
  return elenco.filter((s) => {
    if (f.tipo && s.tipo !== f.tipo) return false;
    if (f.cliente === "nessuno" ? s.clienteId !== null : f.cliente && String(s.clienteId) !== f.cliente) return false;
    if (f.fornitore && String(s.fornitoreId) !== f.fornitore && String(s.registrarId) !== f.fornitore) return false;
    if (f.server && String(s.serverId) !== f.server) return false;
    if (f.stato && s.statoVero !== f.stato) return false;
    if (f.gestione && (f.gestione === "nessuno" ? s.gestione !== null : s.gestione !== f.gestione)) return false;
    if (f.fattura) {
      if (STATI_FATTURA.has(f.fattura)) {
        if (s.fattura !== f.fattura) return false;
      } else if (f.fattura === "nessuno" ? s.fatturazione !== null : s.fatturazione !== f.fattura) return false;
    }
    if (f.stato === "" && f.entro === "" && f.verifica === "" && parole.length === 0 && s.statoVero === "disdetto") {
      // I disdetti si vedono solo se si cercano.
      return false;
    }
    if (f.entro === "scaduti" && s.statoVero !== "scaduto") return false;
    if (limite && (!s.scadenza || s.scadenza < oggi || s.scadenza > limite || s.statoVero === "disdetto")) return false;
    if (f.verifica === "si" && !s.daVerificare) return false;
    if (parole.length > 0) {
      const testo = normalizza([s.nome, s.nomeCliente, s.note, s.ipSito, s.utenteServer].filter(Boolean).join(" "));
      if (!parole.every((p) => testo.includes(p))) return false;
    }
    return true;
  });
}
