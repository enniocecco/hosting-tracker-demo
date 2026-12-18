import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/*
 * Tutto quello che l'utente segue per i suoi clienti. «L'utente» è uno solo: il
 * titolare dell'agenzia, che nell'interfaccia parla in prima persona («li pago io»).
 *
 * Gli importi sono in centesimi di euro (interi), le date senza ora (`AAAA-MM-GG`).
 * Nessuna password né chiave: per gli accessi c'è solo il nome della voce su 1Password.
 */

export const tipoServer = pgEnum("tipo_server", [
  "dedicato",
  "vps",
  "condiviso",
  "cloud",
  "altro",
]);

export const statoServer = pgEnum("stato_server", ["attivo", "in_dismissione", "dismesso"]);

export const tipoServizio = pgEnum("tipo_servizio", [
  "dominio",
  "hosting",
  "email",
  "ssl",
  "backup",
  "manutenzione",
  "licenza",
  "dns",
  "altro",
]);

export const ciclo = pgEnum("ciclo", [
  "mensile",
  "trimestrale",
  "semestrale",
  "annuale",
  "biennale",
  "triennale",
  "una_tantum",
]);

export const statoServizio = pgEnum("stato_servizio", [
  "attivo",
  "da_rinnovare",
  "scaduto",
  "disdetto",
]);

export const fonte = pgEnum("fonte", ["fattura", "server", "pubblica", "manuale"]);

/** Chi gestisce un servizio, a chi è intestato, su che account sta: io, il cliente, un altro. */
export const parte = pgEnum("parte", ["io", "cliente", "altri"]);

/** Chi paga il fornitore. */
export const pagatore = pgEnum("pagatore", ["io", "cliente", "nessuno"]);

/** Se l'utente fattura il servizio al cliente: sì, no, o è compreso in un altro servizio. */
export const fatturazione = pgEnum("fatturazione", ["si", "no", "compreso"]);

const tempi = {
  creato: timestamp({ withTimezone: true }).notNull().defaultNow(),
  aggiornato: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const clienti = pgTable(
  "clienti",
  {
    id: serial().primaryKey(),
    nome: text().notNull(),
    partitaIva: text(),
    codiceFiscale: text(),
    email: text(),
    telefono: text(),
    referente: text(),
    indirizzo: text(),
    note: text(),
    /** Id del cliente su Fatture in Cloud: la chiave dell'import. */
    ficId: text(),
    daVerificare: boolean().notNull().default(false),
    /** «Cose mie»: i siti e i domini dell'utente, fuori dai totali. */
    interno: boolean().notNull().default(false),
    ...tempi,
  },
  (t) => [uniqueIndex("clienti_fic_id").on(t.ficId), index("clienti_nome").on(t.nome)],
);

export const fornitori = pgTable(
  "fornitori",
  {
    id: serial().primaryKey(),
    nome: text().notNull(),
    /** Cosa fa: registrar, hosting, email, dns… testo libero, per mostrarlo. */
    categoria: text(),
    pannello: text(),
    voce1Password: text("voce_1password"),
    /** L'utente ha un account suo presso questo fornitore. */
    mioAccount: boolean().notNull().default(false),
    note: text(),
    ...tempi,
  },
  (t) => [uniqueIndex("fornitori_nome").on(sql`lower(${t.nome})`)],
);

export const server = pgTable(
  "server",
  {
    id: serial().primaryKey(),
    nome: text().notNull(),
    fornitoreId: integer().references(() => fornitori.id, { onDelete: "set null" }),
    /** Se il server è di un cliente (lo paga lui o lo rifattura l'utente). */
    clienteId: integer().references(() => clienti.id, { onDelete: "set null" }),
    tipo: tipoServer().notNull().default("vps"),
    stato: statoServer().notNull().default("attivo"),
    ip: text(),
    hostname: text(),
    datacenter: text(),
    sistema: text(),
    pannello: text(),
    voce1Password: text("voce_1password"),
    discoGb: integer(),
    costoCentesimi: integer(),
    costoCiclo: ciclo(),
    /** Chi paga il fornitore del server. `null`: da verificare. */
    pagaFornitore: pagatore(),
    prossimoRinnovo: date({ mode: "string" }),
    rinnovoAutomatico: boolean().notNull().default(true),
    dismissione: date({ mode: "string" }),
    fonte: fonte().notNull().default("manuale"),
    daVerificare: boolean().notNull().default(false),
    note: text(),
    ...tempi,
  },
  (t) => [uniqueIndex("server_ip").on(t.ip)],
);

export const servizi = pgTable(
  "servizi",
  {
    id: serial().primaryKey(),
    clienteId: integer().references(() => clienti.id, { onDelete: "set null" }),
    tipo: tipoServizio().notNull(),
    /** Il dominio, o il nome del servizio. */
    nome: text().notNull(),
    fornitoreId: integer().references(() => fornitori.id, { onDelete: "set null" }),
    serverId: integer().references(() => server.id, { onDelete: "set null" }),
    voce1Password: text("voce_1password"),

    // Dominio
    registrarId: integer().references(() => fornitori.id, { onDelete: "set null" }),
    nameserver: text(),
    /** Chi gestisce i DNS (Cloudflare, il registrar…). */
    dnsPresso: text(),
    /** Dove punta il sito: indirizzo del record A. */
    ipSito: text(),
    /** Record MX, separati da virgola. */
    mx: text(),
    postaPresso: text(),

    // Hosting
    utenteServer: text(),
    spazioUsatoMb: integer(),
    quotaMb: integer(),
    php: text(),
    cms: text(),
    cmsVersione: text(),
    databaseN: integer(),

    // Email
    caselle: integer(),

    // Chi gestisce, di chi è, chi paga. `null` vuol dire «da verificare».
    gestione: parte(),
    /** Chi, quando lo gestisce un altro (agenzia, fornitore). */
    gestoreNome: text(),
    intestatario: parte(),
    intestatarioNome: text(),
    /** Su che account sta, presso il fornitore (o il registrar). */
    account: parte(),
    accountNome: text(),
    pagaFornitore: pagatore(),

    // Fatturazione al cliente.
    fatturazione: fatturazione(),
    /** Il servizio in cui è compreso, quando la fatturazione è «compreso». */
    compresoInId: integer().references((): AnyPgColumn => servizi.id, { onDelete: "set null" }),
    /** Quando va fatturato la prossima volta. L'ultima volta si legge dalle fatture collegate. */
    prossimaFattura: date({ mode: "string" }),

    costoCentesimi: integer(),
    costoCiclo: ciclo(),
    prezzoCentesimi: integer(),
    prezzoCiclo: ciclo(),

    dataInizio: date({ mode: "string" }),
    /** La scadenza presso il fornitore (il registrar per i domini). */
    prossimoRinnovo: date({ mode: "string" }),
    stato: statoServizio().notNull().default("attivo"),
    rinnovoAutomatico: boolean().notNull().default(false),

    fonte: fonte().notNull().default("manuale"),
    daVerificare: boolean().notNull().default(false),
    /** Quando l'utente l'ha confermato l'ultima volta. */
    verificato: timestamp({ withTimezone: true }),
    note: text(),
    /** Chi l'ha creato in automatico, per non crearlo due volte. */
    chiaveImport: text(),
    ...tempi,
  },
  (t) => [
    uniqueIndex("servizi_chiave_import").on(t.chiaveImport),
    index("servizi_cliente").on(t.clienteId),
    index("servizi_server").on(t.serverId),
    index("servizi_rinnovo").on(t.prossimoRinnovo),
    index("servizi_prossima_fattura").on(t.prossimaFattura),
  ],
);

export const fatture = pgTable(
  "fatture",
  {
    id: serial().primaryKey(),
    /** Id della fattura su Fatture in Cloud: la chiave dell'import. */
    ficId: text().notNull(),
    numero: text(),
    data: date({ mode: "string" }).notNull(),
    clienteId: integer().references(() => clienti.id, { onDelete: "set null" }),
    ficClienteId: text(),
    nomeCliente: text(),
    totaleNettoCentesimi: integer().notNull().default(0),
    totaleLordoCentesimi: integer().notNull().default(0),
    incassata: boolean().notNull().default(false),
    dataIncasso: date({ mode: "string" }),
    ...tempi,
  },
  (t) => [
    uniqueIndex("fatture_fic_id").on(t.ficId),
    index("fatture_cliente").on(t.clienteId),
    index("fatture_data").on(t.data),
  ],
);

export const righeFattura = pgTable(
  "righe_fattura",
  {
    id: serial().primaryKey(),
    fatturaId: integer()
      .notNull()
      .references(() => fatture.id, { onDelete: "cascade" }),
    posizione: integer().notNull(),
    descrizione: text().notNull().default(""),
    quantita: numeric({ precision: 12, scale: 3, mode: "number" }).notNull().default(1),
    prezzoUnitarioCentesimi: integer().notNull().default(0),
    importoNettoCentesimi: integer().notNull().default(0),
    servizioId: integer().references(() => servizi.id, { onDelete: "set null" }),
    ...tempi,
  },
  (t) => [
    uniqueIndex("righe_fattura_posizione").on(t.fatturaId, t.posizione),
    index("righe_fattura_servizio").on(t.servizioId),
  ],
);

/**
 * Ore che un cliente compra in anticipo. Le attività fatte le scalano; lo stato
 * (attivo, in esaurimento, finito, scaduto) si calcola, non si salva (lib/ore).
 */
export const pacchettiOre = pgTable(
  "pacchetti_ore",
  {
    id: serial().primaryKey(),
    // Senza «on delete»: un cliente con dei pacchetti non si elimina per sbaglio.
    clienteId: integer()
      .notNull()
      .references(() => clienti.id),
    /** Le ore comprate, in minuti. */
    minuti: integer().notNull(),
    prezzoCentesimi: integer(),
    acquistato: date({ mode: "string" }).notNull(),
    scadenza: date({ mode: "string" }),
    fatturaId: integer().references(() => fatture.id, { onDelete: "set null" }),
    /** La riga di fattura che lo vende, se è stato proposto dalle fatture: non si propone due volte. */
    rigaFatturaId: integer().references(() => righeFattura.id, { onDelete: "set null" }),
    /** Quando l'utente l'ha chiuso (ore in più fatturate, o non serve più): esce dalla Panoramica. */
    chiuso: date({ mode: "string" }),
    note: text(),
    ...tempi,
  },
  (t) => [index("pacchetti_ore_cliente").on(t.clienteId), uniqueIndex("pacchetti_ore_riga").on(t.rigaFatturaId)],
);

/** Il lavoro fatto per un cliente: scala le ore dal suo pacchetto. */
export const attivita = pgTable(
  "attivita",
  {
    id: serial().primaryKey(),
    pacchettoId: integer()
      .notNull()
      .references(() => pacchettiOre.id, { onDelete: "cascade" }),
    data: date({ mode: "string" }).notNull(),
    descrizione: text().notNull(),
    minuti: integer().notNull(),
    /** Il sito o il servizio su cui si è lavorato, se serve dirlo. */
    servizioId: integer().references(() => servizi.id, { onDelete: "set null" }),
    ...tempi,
  },
  (t) => [index("attivita_pacchetto").on(t.pacchettoId), index("attivita_data").on(t.data)],
);

/** Freno ai tentativi di accesso: uno per indirizzo, condiviso fra tutte le istanze. */
export const tentativiAccesso = pgTable("tentativi_accesso", {
  chi: text().primaryKey(),
  quanti: integer().notNull(),
  scade: timestamp({ withTimezone: true }).notNull(),
});

/**
 * Servizi creati in automatico che l'utente ha eliminato: gli import successivi non
 * li ricreano.
 */
export const scarti = pgTable("scarti", {
  chiave: text().primaryKey(),
  quando: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Storico degli aggiornamenti da Fatture in Cloud e delle altre letture automatiche. */
export const importazioni = pgTable("importazioni", {
  id: serial().primaryKey(),
  tipo: text().notNull(),
  iniziata: timestamp({ withTimezone: true }).notNull().defaultNow(),
  finita: timestamp({ withTimezone: true }),
  esito: text(),
  conteggi: jsonb().$type<Record<string, number>>(),
});

export type Cliente = typeof clienti.$inferSelect;
export type Fornitore = typeof fornitori.$inferSelect;
export type Server = typeof server.$inferSelect;
export type Servizio = typeof servizi.$inferSelect;
export type Fattura = typeof fatture.$inferSelect;
export type RigaFattura = typeof righeFattura.$inferSelect;
export type PacchettoOre = typeof pacchettiOre.$inferSelect;
export type Attivita = typeof attivita.$inferSelect;

export type TipoServizio = (typeof tipoServizio.enumValues)[number];
export type Ciclo = (typeof ciclo.enumValues)[number];
export type StatoServizio = (typeof statoServizio.enumValues)[number];
export type Fonte = (typeof fonte.enumValues)[number];
export type Parte = (typeof parte.enumValues)[number];
export type Pagatore = (typeof pagatore.enumValues)[number];
export type Fatturazione = (typeof fatturazione.enumValues)[number];
export type TipoServer = (typeof tipoServer.enumValues)[number];
export type StatoServer = (typeof statoServer.enumValues)[number];
