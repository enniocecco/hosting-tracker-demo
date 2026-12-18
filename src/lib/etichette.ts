import type {
  Ciclo,
  Fatturazione,
  Fonte,
  Pagatore,
  Parte,
  StatoServer,
  StatoServizio,
  TipoServer,
  TipoServizio,
} from "@/db/schema";

/** I nomi che si leggono nell'app, nell'ordine in cui compaiono nei menu. */

export const TIPI_SERVIZIO: Record<TipoServizio, string> = {
  dominio: "Dominio",
  hosting: "Hosting",
  email: "Email",
  ssl: "Certificato SSL",
  backup: "Backup",
  manutenzione: "Manutenzione",
  licenza: "Licenza",
  dns: "DNS e CDN",
  altro: "Altro",
};

export const CICLI: Record<Ciclo, string> = {
  mensile: "al mese",
  trimestrale: "ogni 3 mesi",
  semestrale: "ogni 6 mesi",
  annuale: "all'anno",
  biennale: "ogni 2 anni",
  triennale: "ogni 3 anni",
  una_tantum: "una volta",
};

export const NOMI_CICLI: Record<Ciclo, string> = {
  mensile: "Mensile",
  trimestrale: "Trimestrale",
  semestrale: "Semestrale",
  annuale: "Annuale",
  biennale: "Biennale",
  triennale: "Triennale",
  una_tantum: "Una tantum",
};

export const STATI_SERVIZIO: Record<StatoServizio, string> = {
  attivo: "Attivo",
  da_rinnovare: "Da rinnovare",
  scaduto: "Scaduto",
  disdetto: "Disdetto",
};

export const FONTI: Record<Fonte, string> = {
  fattura: "Fattura",
  server: "Server",
  pubblica: "Registro pubblico",
  manuale: "Manuale",
};

export const TIPI_SERVER: Record<TipoServer, string> = {
  dedicato: "Dedicato",
  vps: "VPS",
  condiviso: "Condiviso",
  cloud: "Cloud",
  altro: "Altro",
};

export const STATI_SERVER: Record<StatoServer, string> = {
  attivo: "Attivo",
  in_dismissione: "In dismissione",
  dismesso: "Dismesso",
};

/** Chi lo gestisce. */
export const GESTIONE: Record<Parte, string> = {
  io: "Io",
  cliente: "Il cliente",
  altri: "Un altro",
};

/** Intestato a. */
export const INTESTATARIO: Record<Parte, string> = {
  io: "Me",
  cliente: "Il cliente",
  altri: "Un altro",
};

/** Su che account sta. */
export const ACCOUNT: Record<Parte, string> = {
  io: "Il mio",
  cliente: "Del cliente",
  altri: "Di un altro",
};

/** Chi paga il fornitore. */
export const PAGA: Record<Pagatore, string> = {
  io: "Io",
  cliente: "Il cliente",
  nessuno: "Nessuno (gratis)",
};

/** Lo fatturo al cliente. */
export const FATTURAZIONE: Record<Fatturazione, string> = {
  si: "Sì",
  no: "No",
  compreso: "Compreso in un altro servizio",
};

/** «Compreso nell'hosting»: il tipo con la preposizione giusta. */
export const NEL_TIPO: Record<TipoServizio, string> = {
  dominio: "nel dominio",
  hosting: "nell'hosting",
  email: "nell'email",
  ssl: "nel certificato SSL",
  backup: "nel backup",
  manutenzione: "nella manutenzione",
  licenza: "nella licenza",
  dns: "nel DNS",
  altro: "in un altro servizio",
};

/** Le stesse scelte, corte, per i pulsanti della coda. */
export const CORTE = {
  gestione: { io: "Io", cliente: "Cliente", altri: "Altri" } satisfies Record<Parte, string>,
  account: { io: "Mio", cliente: "Del cliente", altri: "Altri" } satisfies Record<Parte, string>,
  pagaFornitore: { io: "Io", cliente: "Cliente", nessuno: "Nessuno" } satisfies Record<Pagatore, string>,
  fatturazione: { si: "Sì", no: "No", compreso: "Compreso" } satisfies Record<Fatturazione, string>,
};

export function voci<K extends string>(etichette: Record<K, string>): [K, string][] {
  return Object.entries(etichette) as [K, string][];
}
