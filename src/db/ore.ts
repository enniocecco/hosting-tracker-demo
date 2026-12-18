import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { attivita, clienti, fatture, pacchettiOre, righeFattura, scarti, servizi } from "@/db/schema";
import { pacchettoDallaRiga, pacchettoPredefinito, saldo, type PacchettoProposto, type Saldo } from "@/lib/ore";

/*
 * Pacchetti ore e attività: letture e scritture. Ricevono il database, così le
 * prove girano su un Postgres in memoria. Chi le chiama ha già controllato l'accesso.
 */

export interface PacchettoInVista {
  id: number;
  clienteId: number;
  nomeCliente: string;
  minuti: number;
  prezzoCentesimi: number | null;
  acquistato: string;
  scadenza: string | null;
  chiuso: string | null;
  fatturaId: number | null;
  numeroFattura: string | null;
  dataFattura: string | null;
  note: string | null;
  /** Minuti già scalati dalle attività. */
  usati: number;
  ultimaAttivita: string | null;
}

export interface AttivitaInVista {
  id: number;
  pacchettoId: number;
  clienteId: number;
  nomeCliente: string;
  data: string;
  descrizione: string;
  minuti: number;
  servizioId: number | null;
  nomeServizio: string | null;
}

export async function leggiPacchetti(db: Db, filtro: { clienteId?: number; id?: number } = {}): Promise<PacchettoInVista[]> {
  const condizioni = [
    filtro.clienteId !== undefined ? eq(pacchettiOre.clienteId, filtro.clienteId) : undefined,
    filtro.id !== undefined ? eq(pacchettiOre.id, filtro.id) : undefined,
  ].filter(Boolean);
  const righe = await db
    .select({
      p: pacchettiOre,
      nomeCliente: clienti.nome,
      numeroFattura: fatture.numero,
      dataFattura: fatture.data,
      usati: sql<number>`(select coalesce(sum(a.minuti), 0)::int from attivita a where a.pacchetto_id = ${pacchettiOre.id})`,
      ultimaAttivita: sql<string | null>`(select max(a.data)::text from attivita a where a.pacchetto_id = ${pacchettiOre.id})`,
    })
    .from(pacchettiOre)
    .innerJoin(clienti, eq(pacchettiOre.clienteId, clienti.id))
    .leftJoin(fatture, eq(pacchettiOre.fatturaId, fatture.id))
    .where(condizioni.length ? and(...condizioni) : undefined)
    .orderBy(asc(clienti.nome), asc(pacchettiOre.acquistato), asc(pacchettiOre.id));
  return righe.map((r) => ({
    id: r.p.id,
    clienteId: r.p.clienteId,
    nomeCliente: r.nomeCliente,
    minuti: r.p.minuti,
    prezzoCentesimi: r.p.prezzoCentesimi,
    acquistato: r.p.acquistato,
    scadenza: r.p.scadenza,
    chiuso: r.p.chiuso,
    fatturaId: r.p.fatturaId,
    numeroFattura: r.numeroFattura,
    dataFattura: r.dataFattura,
    note: r.p.note,
    usati: Number(r.usati),
    ultimaAttivita: r.ultimaAttivita ?? null,
  }));
}

export async function leggiAttivita(
  db: Db,
  filtro: { clienteId?: number; pacchettoId?: number } = {},
): Promise<AttivitaInVista[]> {
  const condizioni = [
    filtro.clienteId !== undefined ? eq(pacchettiOre.clienteId, filtro.clienteId) : undefined,
    filtro.pacchettoId !== undefined ? eq(attivita.pacchettoId, filtro.pacchettoId) : undefined,
  ].filter(Boolean);
  const righe = await db
    .select({
      a: attivita,
      clienteId: pacchettiOre.clienteId,
      nomeCliente: clienti.nome,
      nomeServizio: servizi.nome,
    })
    .from(attivita)
    .innerJoin(pacchettiOre, eq(attivita.pacchettoId, pacchettiOre.id))
    .innerJoin(clienti, eq(pacchettiOre.clienteId, clienti.id))
    .leftJoin(servizi, eq(attivita.servizioId, servizi.id))
    .where(condizioni.length ? and(...condizioni) : undefined)
    .orderBy(desc(attivita.data), desc(attivita.id));
  return righe.map((r) => ({
    id: r.a.id,
    pacchettoId: r.a.pacchettoId,
    clienteId: r.clienteId,
    nomeCliente: r.nomeCliente,
    data: r.a.data,
    descrizione: r.a.descrizione,
    minuti: r.a.minuti,
    servizioId: r.a.servizioId,
    nomeServizio: r.nomeServizio,
  }));
}

/** Con il saldo calcolato: ore rimaste, in più, stato. */
export function conSaldo<T extends PacchettoInVista>(pacchetti: readonly T[], oggi: string): (T & { saldo: Saldo })[] {
  return pacchetti.map((p) => ({ ...p, saldo: saldo(p, p.usati, oggi) }));
}

export class ErroreOre extends Error {}

/**
 * Il pacchetto da cui scala un'attività nuova del cliente: quello scelto, se è suo,
 * altrimenti il predefinito (lib/ore). Errore se il cliente non ha pacchetti aperti.
 */
export async function pacchettoPerAttivita(
  db: Db,
  clienteId: number,
  scelto: number | null,
  oggi: string,
): Promise<number> {
  const suoi = await leggiPacchetti(db, { clienteId });
  if (scelto !== null) {
    if (!suoi.some((p) => p.id === scelto)) throw new ErroreOre("Questo pacchetto non è del cliente.");
    return scelto;
  }
  const predefinito = pacchettoPredefinito(suoi, (p) => p.usati, oggi);
  if (!predefinito) throw new ErroreOre("Il cliente non ha un pacchetto ore aperto: aggiungine uno.");
  return predefinito.id;
}

export interface NuovaAttivita {
  clienteId: number;
  pacchettoId: number | null;
  data: string;
  descrizione: string;
  minuti: number;
  servizioId: number | null;
}

/** Il sito o servizio vale solo se è dello stesso cliente. */
async function servizioDelCliente(db: Db, servizioId: number | null, clienteId: number): Promise<number | null> {
  if (servizioId === null) return null;
  const [s] = await db
    .select({ id: servizi.id })
    .from(servizi)
    .where(and(eq(servizi.id, servizioId), eq(servizi.clienteId, clienteId)));
  return s?.id ?? null;
}

export async function inserisciAttivita(db: Db, nuova: NuovaAttivita, oggi: string) {
  const pacchettoId = await pacchettoPerAttivita(db, nuova.clienteId, nuova.pacchettoId, oggi);
  const [riga] = await db
    .insert(attivita)
    .values({
      pacchettoId,
      data: nuova.data,
      descrizione: nuova.descrizione,
      minuti: nuova.minuti,
      servizioId: await servizioDelCliente(db, nuova.servizioId, nuova.clienteId),
    })
    .returning();
  return riga;
}

/** Cambia un'attività; può passare a un altro pacchetto, ma solo dello stesso cliente. */
export async function aggiornaAttivita(
  db: Db,
  id: number,
  dati: Omit<NuovaAttivita, "clienteId" | "pacchettoId"> & { pacchettoId: number },
) {
  const [prima] = await db
    .select({ clienteId: pacchettiOre.clienteId })
    .from(attivita)
    .innerJoin(pacchettiOre, eq(attivita.pacchettoId, pacchettiOre.id))
    .where(eq(attivita.id, id));
  if (!prima) throw new ErroreOre("Attività non trovata.");
  const [destinazione] = await db
    .select({ clienteId: pacchettiOre.clienteId })
    .from(pacchettiOre)
    .where(eq(pacchettiOre.id, dati.pacchettoId));
  if (!destinazione || destinazione.clienteId !== prima.clienteId) {
    throw new ErroreOre("Si può spostare solo in un pacchetto dello stesso cliente.");
  }
  await db
    .update(attivita)
    .set({
      pacchettoId: dati.pacchettoId,
      data: dati.data,
      descrizione: dati.descrizione,
      minuti: dati.minuti,
      servizioId: await servizioDelCliente(db, dati.servizioId, prima.clienteId),
    })
    .where(eq(attivita.id, id));
}

/** La chiave in `scarti` di una riga di fattura che l'utente ha detto non essere un pacchetto. */
export const chiaveScartoPacchetto = (rigaId: number) => `pacchetto-ore:riga:${rigaId}`;

export interface PropostaPacchetto extends PacchettoProposto {
  rigaId: number;
  descrizione: string;
  importoCentesimi: number;
  fatturaId: number;
  numeroFattura: string | null;
  dataFattura: string;
  clienteId: number | null;
  nomeCliente: string | null;
}

/**
 * Le righe delle fatture che sembrano vendere un pacchetto ore, ancora da
 * confermare: senza un pacchetto creato da loro e non scartate.
 */
export async function propostePacchetti(db: Db): Promise<PropostaPacchetto[]> {
  const righe = await db
    .select({
      rigaId: righeFattura.id,
      descrizione: righeFattura.descrizione,
      importoCentesimi: righeFattura.importoNettoCentesimi,
      fatturaId: fatture.id,
      numeroFattura: fatture.numero,
      dataFattura: fatture.data,
      clienteId: fatture.clienteId,
      nomeCliente: sql<string | null>`coalesce(${clienti.nome}, ${fatture.nomeCliente})`,
    })
    .from(righeFattura)
    .innerJoin(fatture, eq(righeFattura.fatturaId, fatture.id))
    .leftJoin(clienti, eq(fatture.clienteId, clienti.id))
    .leftJoin(pacchettiOre, eq(pacchettiOre.rigaFatturaId, righeFattura.id))
    .leftJoin(scarti, eq(scarti.chiave, sql`'pacchetto-ore:riga:' || ${righeFattura.id}`))
    // Prima un filtro grosso nel database (un numero seguito da «ore» o «h»), poi quello vero.
    .where(and(isNull(pacchettiOre.id), isNull(scarti.chiave), sql`${righeFattura.descrizione} ~* '\\d\\s*(ore|h)\\M'`))
    .orderBy(desc(fatture.data), asc(righeFattura.posizione));
  return righe.flatMap((r) => {
    const proposto = pacchettoDallaRiga(r.descrizione);
    return proposto ? [{ ...r, ...proposto }] : [];
  });
}

export async function scartaProposta(db: Db, rigaId: number): Promise<void> {
  await db.insert(scarti).values({ chiave: chiaveScartoPacchetto(rigaId) }).onConflictDoNothing();
}

/** Crea il pacchetto da una riga di fattura, con le ore e la scadenza che l'utente ha confermato. */
export async function confermaProposta(
  db: Db,
  rigaId: number,
  scelte: { clienteId: number; minuti: number; scadenza: string | null },
): Promise<number> {
  const [riga] = await db
    .select({
      descrizione: righeFattura.descrizione,
      importo: righeFattura.importoNettoCentesimi,
      fatturaId: fatture.id,
      numero: fatture.numero,
      data: fatture.data,
    })
    .from(righeFattura)
    .innerJoin(fatture, eq(righeFattura.fatturaId, fatture.id))
    .where(eq(righeFattura.id, rigaId));
  if (!riga) throw new ErroreOre("Riga di fattura non trovata.");
  const [nuovo] = await db
    .insert(pacchettiOre)
    .values({
      clienteId: scelte.clienteId,
      minuti: scelte.minuti,
      prezzoCentesimi: riga.importo || null,
      acquistato: riga.data,
      scadenza: scelte.scadenza,
      fatturaId: riga.fatturaId,
      rigaFatturaId: rigaId,
      note: `Dalla fattura${riga.numero ? ` n. ${riga.numero}` : ""}: ${riga.descrizione.replace(/\s+/g, " ").trim()}`.slice(0, 1000),
    })
    .returning({ id: pacchettiOre.id });
  return nuovo.id;
}

/** Le fatture da collegare a un pacchetto (quelle con un cliente), le più recenti prima. Sono poche. */
export async function tutteLeFatture(db: Db) {
  return db
    .select({
      id: fatture.id,
      clienteId: fatture.clienteId,
      numero: fatture.numero,
      data: fatture.data,
      totale: fatture.totaleNettoCentesimi,
    })
    .from(fatture)
    .where(isNotNull(fatture.clienteId))
    .orderBy(desc(fatture.data), desc(fatture.id));
}

/**
 * I siti e i servizi del cliente fra cui scegliere per un'attività: un sito una
 * volta sola (il suo hosting, o il primo servizio con quel dominio), poi gli altri
 * servizi senza dominio (manutenzione, licenze…). I disdetti no, tranne quello già scelto.
 */
export function opzioniSiti(
  elenco: readonly { id: number; nome: string; tipo: string; statoVero: string }[],
  sitoDi: (nome: string) => string | null,
  tieni: readonly (number | null)[] = [],
): [number, string][] {
  const siti = new Map<string, { id: number; tipo: string }>();
  const altri: [number, string][] = [];
  for (const s of elenco) {
    if (s.statoVero === "disdetto" && !tieni.includes(s.id)) continue;
    const sito = sitoDi(s.nome);
    if (!sito) {
      altri.push([s.id, s.nome]);
      continue;
    }
    const gia = siti.get(sito);
    if (!gia || (gia.tipo !== "hosting" && s.tipo === "hosting") || tieni.includes(s.id)) siti.set(sito, { id: s.id, tipo: s.tipo });
  }
  const perNome = (a: [number, string], b: [number, string]) => a[1].localeCompare(b[1]);
  return [...[...siti.entries()].map(([sito, { id }]) => [id, sito] as [number, string]).sort(perNome), ...altri.sort(perNome)];
}
