import type { Fatturazione, Pagatore, Parte, TipoServizio } from "@/db/schema";

/*
 * Quali campi di un servizio contano, secondo le scelte già fatte. Un posto solo per
 * il modulo (i campi che non servono spariscono), per gli elenchi e per i conti (i
 * loro valori non contano).
 *
 * Nascondere non cancella: il valore resta salvato e torna se la scelta cambia.
 * Si toglie un campo solo quando è ovvio che non serve; nel dubbio resta.
 * Una scelta ancora da verificare (`null`) non toglie niente.
 */

/** Le scelte che decidono cosa si vede. */
export interface ScelteServizio {
  tipo: TipoServizio;
  gestione: Parte | null;
  intestatario: Parte | null;
  account: Parte | null;
  pagaFornitore: Pagatore | null;
  fatturazione: Fatturazione | null;
}

export interface CampiVisibili {
  /** «Chi è», quando lo gestisce un altro. */
  gestoreNome: boolean;
  /** «A chi», quando è intestato a un altro. */
  intestatarioNome: boolean;
  /** «Di chi è l'account», quando è di un altro. */
  accountNome: boolean;
  /** «Compreso in». */
  compresoIn: boolean;
  /** «Quanto lo fatturo» e ogni quanto. */
  prezzo: boolean;
  prossimaFattura: boolean;
  /** L'ultima fattura e le righe di fattura collegate o da collegare. */
  fatture: boolean;
  /** «Costo per me» e ogni quanto. */
  costo: boolean;
  /** Per un dominio il fornitore è il registrar: un campo solo. */
  registrar: boolean;
  fornitore: boolean;
  /** «Server su cui sta». */
  server: boolean;
  /** Le sezioni dei dati tecnici. */
  dominio: boolean;
  hosting: boolean;
  email: boolean;
}

/** Il prezzo e la prossima fattura contano, tranne se non lo fatturo o è compreso in un altro. */
export function valePrezzo(s: Pick<ScelteServizio, "fatturazione">): boolean {
  return s.fatturazione !== "no" && s.fatturazione !== "compreso";
}

/** Il costo per me conta, tranne se il fornitore lo paga il cliente o non lo paga nessuno. */
export function valeCosto(s: Pick<ScelteServizio, "pagaFornitore">): boolean {
  return s.pagaFornitore !== "cliente" && s.pagaFornitore !== "nessuno";
}

type Tecnici = Pick<CampiVisibili, "server" | "dominio" | "hosting" | "email">;

/**
 * Per tipo: il server e le sezioni Dominio, Hosting, Email. Dove serve anche solo in
 * parte (la posta di un dominio, le caselle di un hosting) restano.
 */
const PER_TIPO: Record<TipoServizio, Tecnici> = {
  dominio: { server: false, dominio: true, hosting: false, email: true },
  hosting: { server: true, dominio: true, hosting: true, email: true },
  email: { server: true, dominio: true, hosting: false, email: true },
  ssl: { server: true, dominio: false, hosting: false, email: false },
  backup: { server: true, dominio: false, hosting: false, email: false },
  manutenzione: { server: true, dominio: false, hosting: false, email: false },
  licenza: { server: true, dominio: false, hosting: false, email: false },
  dns: { server: false, dominio: true, hosting: false, email: false },
  altro: { server: true, dominio: true, hosting: true, email: true },
};

export function campiVisibili(s: ScelteServizio): CampiVisibili {
  const prezzo = valePrezzo(s);
  return {
    gestoreNome: s.gestione === "altri",
    intestatarioNome: s.intestatario === "altri",
    accountNome: s.account === "altri",
    compresoIn: s.fatturazione === "compreso",
    prezzo,
    prossimaFattura: prezzo,
    fatture: s.fatturazione !== "no",
    costo: valeCosto(s),
    registrar: s.tipo === "dominio",
    fornitore: s.tipo !== "dominio",
    ...PER_TIPO[s.tipo],
  };
}

/**
 * I valori dietro ogni campo, anche quelli letti insieme al servizio (il nome del
 * server, l'ultima fattura…). Fornitore e registrar non si toccano: per un dominio il
 * registrar sta anche nel fornitore.
 */
const VALORI: Record<keyof CampiVisibili, readonly string[]> = {
  gestoreNome: ["gestoreNome"],
  intestatarioNome: ["intestatarioNome"],
  accountNome: ["accountNome"],
  compresoIn: ["compresoInId", "nomeCompresoIn", "tipoCompresoIn"],
  prezzo: ["prezzoCentesimi", "prezzoCiclo"],
  prossimaFattura: ["prossimaFattura"],
  fatture: ["ultimaFattura"],
  costo: ["costoCentesimi", "costoCiclo"],
  registrar: [],
  fornitore: [],
  server: ["serverId", "nomeServer", "serverClienteId"],
  dominio: ["nameserver", "dnsPresso", "ipSito", "mx"],
  hosting: ["utenteServer", "spazioUsatoMb", "quotaMb", "php", "cms", "cmsVersione", "databaseN"],
  email: ["caselle", "postaPresso"],
};

/**
 * Il servizio come lo leggono elenchi e conti: i campi che le scelte nascondono
 * diventano vuoti. Il servizio salvato non cambia.
 */
export function soloCampiVisibili<T extends ScelteServizio>(s: T): T {
  const visibili = campiVisibili(s);
  const copia = { ...s } as Record<string, unknown>;
  for (const [chiave, campi] of Object.entries(VALORI) as [keyof CampiVisibili, readonly string[]][]) {
    if (visibili[chiave]) continue;
    for (const campo of campi) if (campo in copia) copia[campo] = null;
  }
  return copia as T;
}
