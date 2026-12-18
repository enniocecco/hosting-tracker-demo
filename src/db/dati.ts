import "server-only";

import { aliasedTable, and, asc, count, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  clienti,
  fatture,
  fornitori,
  importazioni,
  righeFattura,
  server,
  servizi,
  type Servizio,
} from "@/db/schema";
import { conSaldo, leggiAttivita, leggiPacchetti, propostePacchetti } from "@/db/ore";
import { inizioGiornoRoma, oggiIso } from "@/lib/date";
import { TIPI_SERVIZIO } from "@/lib/etichette";
import { fatturoAllAnno, sitoDi, statoFattura, type StatoFattura } from "@/lib/gestione";
import { annuo } from "@/lib/importi";
import { saldo } from "@/lib/ore";
import { prossimaScadenza, statoEffettivo } from "@/lib/scadenze";
import { soloCampiVisibili } from "@/lib/visibili";

/*
 * Le letture delle pagine. Chi le chiama ha già controllato l'accesso.
 * I dati sono pochi (centinaia di righe): conviene leggerli tutti e calcolare
 * stato e scadenze in un posto solo (lib/scadenze), uguale ovunque.
 *
 * Elenchi e conti leggono i servizi senza i campi che le scelte nascondono
 * (lib/visibili): un prezzo rimasto salvato in un servizio che non fatturo non conta.
 * I moduli invece partono dai valori salvati, così una scelta cambiata li ritrova.
 */

const registrar = aliasedTable(fornitori, "registrar");

/** Un servizio per elenchi e conti: i campi che le scelte nascondono sono vuoti. */
export type ServizioInElenco = Servizio & {
  nomeCliente: string | null;
  clienteInterno: boolean | null;
  nomeFornitore: string | null;
  nomeServer: string | null;
  nomeRegistrar: string | null;
  /** Il registrar (o il fornitore) è uno di quelli dove l'utente ha un account. */
  fornitoreMioAccount: string | null;
  /** Il cliente del server su cui sta: `null` se il server è dell'utente. */
  serverClienteId: number | null;
  nomeCompresoIn: string | null;
  tipoCompresoIn: Servizio["tipo"] | null;
  /** La fattura collegata più recente. */
  ultimaFattura: string | null;
  /** Calcolati: la scadenza vera (con il rinnovo automatico va avanti) e lo stato. */
  scadenza: string | null;
  statoVero: Servizio["stato"];
  fattura: StatoFattura | null;
};

export async function tuttiIServizi(oggi = oggiIso()): Promise<ServizioInElenco[]> {
  const righe = await db
    .select({
      servizio: servizi,
      nomeCliente: clienti.nome,
      clienteInterno: clienti.interno,
      nomeFornitore: fornitori.nome,
      fornitoreMio: fornitori.mioAccount,
      nomeServer: server.nome,
      serverClienteId: server.clienteId,
      nomeRegistrar: registrar.nome,
      registrarMio: registrar.mioAccount,
      nomeCompresoIn: sql<string | null>`(select c.nome from servizi c where c.id = ${servizi.compresoInId})`,
      tipoCompresoIn: sql<Servizio["tipo"] | null>`(select c.tipo from servizi c where c.id = ${servizi.compresoInId})`,
      ultimaFattura: sql<string | null>`(select max(f.data)::text from righe_fattura r join fatture f on f.id = r.fattura_id where r.servizio_id = ${servizi.id})`,
    })
    .from(servizi)
    .leftJoin(clienti, eq(servizi.clienteId, clienti.id))
    .leftJoin(fornitori, eq(servizi.fornitoreId, fornitori.id))
    .leftJoin(server, eq(servizi.serverId, server.id))
    .leftJoin(registrar, eq(servizi.registrarId, registrar.id))
    .orderBy(asc(servizi.nome));
  return righe.map((r) => {
    const s = soloCampiVisibili({
      ...r.servizio,
      nomeCliente: r.nomeCliente,
      clienteInterno: r.clienteInterno,
      nomeFornitore: r.nomeFornitore,
      nomeServer: r.nomeServer,
      nomeRegistrar: r.nomeRegistrar,
      fornitoreMioAccount: r.registrarMio ? r.nomeRegistrar : r.fornitoreMio ? r.nomeFornitore : null,
      serverClienteId: r.serverClienteId,
      nomeCompresoIn: r.nomeCompresoIn,
      tipoCompresoIn: r.tipoCompresoIn,
      ultimaFattura: r.ultimaFattura ?? null,
    });
    return {
      ...s,
      // La scadenza è presso il fornitore: non cambia se non fatturo o se paga il cliente.
      scadenza: prossimaScadenza(r.servizio, oggi),
      statoVero: statoEffettivo(r.servizio, oggi),
      fattura: statoFattura(s, oggi),
    };
  });
}

export type ServerInElenco = typeof server.$inferSelect & {
  nomeFornitore: string | null;
  nomeCliente: string | null;
  scadenza: string | null;
};

export async function tuttiIServer(oggi = oggiIso()): Promise<ServerInElenco[]> {
  const righe = await db
    .select({ server, nomeFornitore: fornitori.nome, nomeCliente: clienti.nome })
    .from(server)
    .leftJoin(fornitori, eq(server.fornitoreId, fornitori.id))
    .leftJoin(clienti, eq(server.clienteId, clienti.id))
    .orderBy(asc(server.nome));
  return righe.map((r) => ({
    ...r.server,
    nomeFornitore: r.nomeFornitore,
    nomeCliente: r.nomeCliente,
    scadenza: prossimaScadenza(
      {
        stato: r.server.stato === "dismesso" ? "disdetto" : "attivo",
        prossimoRinnovo: r.server.prossimoRinnovo,
        rinnovoAutomatico: r.server.rinnovoAutomatico,
        costoCiclo: r.server.costoCiclo,
      },
      oggi,
    ),
  }));
}

/** Servizi e server che contano per i totali: non disdetti, non dismessi. */
export function vivi<T extends { statoVero?: string; stato?: string }>(voci: T[]): T[] {
  return voci.filter((v) => (v.statoVero ?? v.stato) !== "disdetto" && v.stato !== "dismesso");
}

export async function panoramica() {
  const oggi = oggiIso();
  const [elencoServizi, elencoServer, [ultimo], pacchetti, proposte] = await Promise.all([
    tuttiIServizi(oggi),
    tuttiIServer(oggi),
    db.select().from(importazioni).orderBy(desc(importazioni.iniziata)).limit(1),
    leggiPacchetti(db),
    propostePacchetti(db),
  ]);
  return {
    oggi,
    servizi: elencoServizi,
    server: elencoServer,
    ultimo: ultimo ?? null,
    pacchetti: conSaldo(pacchetti, oggi),
    pacchettiDaConfermare: proposte.length,
  };
}

export async function opzioni() {
  const [c, f, s] = await Promise.all([
    db.select({ id: clienti.id, nome: clienti.nome }).from(clienti).orderBy(asc(clienti.nome)),
    db.select({ id: fornitori.id, nome: fornitori.nome }).from(fornitori).orderBy(asc(fornitori.nome)),
    db.select({ id: server.id, nome: server.nome }).from(server).orderBy(asc(server.nome)),
  ]);
  const coppie = (righe: { id: number; nome: string }[]) => righe.map((r) => [r.id, r.nome] as const);
  return { clienti: coppie(c), fornitori: coppie(f), server: coppie(s) };
}

export interface ProssimaFattura {
  data: string;
  centesimi: number;
  nomi: string[];
}

/** La prossima fattura di un insieme di servizi: la data più vicina, con importi e nomi di quel giorno. */
export function prossimaFatturaDi(voci: readonly ServizioInElenco[]): ProssimaFattura | null {
  const future = voci.filter((s) => s.fattura === "presto" || s.fattura === "ok");
  const data = future.map((s) => s.prossimaFattura!).sort()[0];
  if (!data) return null;
  const quel = future.filter((s) => s.prossimaFattura === data);
  return { data, centesimi: quel.reduce((t, s) => t + (s.prezzoCentesimi ?? 0), 0), nomi: quel.map((s) => s.nome) };
}

/** Da fatturare adesso: data passata, ma non fermo da due cicli (quello va controllato). */
export function daFatturareOra(voci: readonly ServizioInElenco[]) {
  const elenco = voci.filter((s) => s.fattura === "da_fatturare");
  return { quanti: elenco.length, centesimi: elenco.reduce((t, s) => t + (s.prezzoCentesimi ?? 0), 0), elenco };
}

export async function elencoClienti() {
  const oggi = oggiIso();
  const [elenco, elencoServizi, fatturato] = await Promise.all([
    db.select().from(clienti).orderBy(asc(clienti.nome)),
    tuttiIServizi(oggi),
    db
      .select({
        clienteId: fatture.clienteId,
        totale: sql<number>`coalesce(sum(${fatture.totaleNettoCentesimi}), 0)::int`,
      })
      .from(fatture)
      .where(sql`${fatture.data} >= ${`${Number(oggi.slice(0, 4)) - 1}-01-01`}`)
      .groupBy(fatture.clienteId),
  ]);
  const perCliente = new Map<number, ServizioInElenco[]>();
  for (const s of elencoServizi) {
    if (s.clienteId === null) continue;
    perCliente.set(s.clienteId, [...(perCliente.get(s.clienteId) ?? []), s]);
  }
  const fatturatoPer = new Map(fatturato.map((f) => [f.clienteId, f]));
  return elenco.map((c) => {
    const suoi = perCliente.get(c.id) ?? [];
    const attivi = vivi(suoi);
    const ora = daFatturareOra(attivi);
    return {
      ...c,
      servizi: attivi.length,
      fatturoAnno: fatturoAllAnno(attivi),
      prossimaFattura: prossimaFatturaDi(attivi),
      daFatturare: ora.centesimi,
      daFatturareQuanti: ora.quanti,
      scaduti: attivi.filter((s) => s.statoVero === "scaduto").length,
      daVerificareServizi: suoi.filter((s) => s.daVerificare).length,
      fatturatoRecente: fatturatoPer.get(c.id)?.totale ?? 0,
    };
  });
}

export async function schedaCliente(id: number) {
  const oggi = oggiIso();
  const [cliente] = await db.select().from(clienti).where(eq(clienti.id, id));
  if (!cliente) return null;
  const [elencoServizi, elencoFatture, elencoServer, collegamenti] = await Promise.all([
    tuttiIServizi(oggi).then((tutti) => tutti.filter((s) => s.clienteId === id)),
    db
      .select()
      .from(fatture)
      .where(eq(fatture.clienteId, id))
      .orderBy(desc(fatture.data), desc(fatture.numero)),
    tuttiIServer(oggi).then((tutti) => tutti.filter((s) => s.clienteId === id)),
    db
      .selectDistinct({ fatturaId: righeFattura.fatturaId, nome: servizi.nome, tipo: servizi.tipo })
      .from(righeFattura)
      .innerJoin(fatture, eq(righeFattura.fatturaId, fatture.id))
      .innerJoin(servizi, eq(righeFattura.servizioId, servizi.id))
      .where(eq(fatture.clienteId, id)),
  ]);
  const perAnno = new Map<string, number>();
  for (const f of elencoFatture) {
    const anno = f.data.slice(0, 4);
    perAnno.set(anno, (perAnno.get(anno) ?? 0) + f.totaleNettoCentesimi);
  }
  const per = new Map<number, { nome: string; tipo: Servizio["tipo"] }[]>();
  for (const c of collegamenti) per.set(c.fatturaId, [...(per.get(c.fatturaId) ?? []), { nome: c.nome, tipo: c.tipo }]);
  return {
    oggi,
    cliente,
    servizi: elencoServizi,
    server: elencoServer,
    fatture: elencoFatture.map((f) => ({ ...f, per: per.get(f.id) ?? [] })),
    fatturatoPerAnno: [...perAnno.entries()].sort((a, b) => b[0].localeCompare(a[0])),
  };
}

export async function servizio(id: number) {
  const oggi = oggiIso();
  const tutti = await tuttiIServizi(oggi);
  const s = tutti.find((x) => x.id === id);
  if (!s) return null;
  const [[salvato], collegate, daCollegare] = await Promise.all([
    // Per il modulo: i valori salvati, anche quelli che le scelte nascondono.
    db.select().from(servizi).where(eq(servizi.id, id)),
    db
      .select({
        id: righeFattura.id,
        descrizione: righeFattura.descrizione,
        importo: righeFattura.importoNettoCentesimi,
        fatturaId: fatture.id,
        numero: fatture.numero,
        data: fatture.data,
      })
      .from(righeFattura)
      .innerJoin(fatture, eq(righeFattura.fatturaId, fatture.id))
      .where(eq(righeFattura.servizioId, id))
      .orderBy(desc(fatture.data)),
    // Le righe dello stesso cliente ancora senza servizio: si collegano da qui.
    s.clienteId
      ? db
          .select({
            id: righeFattura.id,
            descrizione: righeFattura.descrizione,
            importo: righeFattura.importoNettoCentesimi,
            fatturaId: fatture.id,
            numero: fatture.numero,
            data: fatture.data,
          })
          .from(righeFattura)
          .innerJoin(fatture, eq(righeFattura.fatturaId, fatture.id))
          .where(and(eq(fatture.clienteId, s.clienteId), isNull(righeFattura.servizioId)))
          .orderBy(desc(fatture.data))
          .limit(30)
      : Promise.resolve([]),
  ]);
  // In cosa può essere compreso: gli altri servizi attivi dello stesso cliente.
  const compresoIn = s.clienteId
    ? tutti
        .filter((x) => x.clienteId === s.clienteId && x.id !== id && x.statoVero !== "disdetto")
        .map((x) => [x.id, `${x.nome} · ${TIPI_SERVIZIO[x.tipo].toLowerCase()}`] as const)
    : [];
  return { oggi, servizio: s, salvato: salvato ?? s, righe: collegate, daCollegare, compresoIn };
}

/** «Crea simile»: il servizio da cui partire e in cosa può essere compreso il nuovo. */
export async function servizioDaCopiare(id: number) {
  const [[s], tutti] = await Promise.all([db.select().from(servizi).where(eq(servizi.id, id)), tuttiIServizi()]);
  if (!s) return null;
  const compresoIn = s.clienteId
    ? tutti
        .filter((x) => x.clienteId === s.clienteId && x.statoVero !== "disdetto")
        .map((x) => [x.id, `${x.nome} · ${TIPI_SERVIZIO[x.tipo].toLowerCase()}`] as const)
    : [];
  return { servizio: s, compresoIn };
}

export async function schedaServer(id: number) {
  const oggi = oggiIso();
  const elenco = await tuttiIServer(oggi);
  const s = elenco.find((x) => x.id === id);
  if (!s) return null;
  const ospitati = (await tuttiIServizi(oggi)).filter((x) => x.serverId === id);
  return { oggi, server: s, servizi: ospitati };
}

export async function elencoFornitori() {
  const [elenco, usi, usiServer, usiRegistrar] = await Promise.all([
    db.select().from(fornitori).orderBy(asc(fornitori.nome)),
    db
      .select({ id: servizi.fornitoreId, quanti: count() })
      .from(servizi)
      .where(isNotNull(servizi.fornitoreId))
      .groupBy(servizi.fornitoreId),
    db
      .select({ id: server.fornitoreId, quanti: count() })
      .from(server)
      .where(isNotNull(server.fornitoreId))
      .groupBy(server.fornitoreId),
    db
      .select({ id: servizi.registrarId, quanti: count() })
      .from(servizi)
      .where(isNotNull(servizi.registrarId))
      .groupBy(servizi.registrarId),
  ]);
  const mappa = (righe: { id: number | null; quanti: number }[]) =>
    new Map(righe.map((r) => [r.id, Number(r.quanti)]));
  const [s, sv, r] = [mappa(usi), mappa(usiServer), mappa(usiRegistrar)];
  return elenco.map((f) => ({
    ...f,
    servizi: s.get(f.id) ?? 0,
    server: sv.get(f.id) ?? 0,
    domini: r.get(f.id) ?? 0,
  }));
}

export async function fornitore(id: number) {
  const [riga] = await db.select().from(fornitori).where(eq(fornitori.id, id));
  return riga ?? null;
}

export async function elencoFatture() {
  return db
    .select({
      id: fatture.id,
      numero: fatture.numero,
      data: fatture.data,
      clienteId: fatture.clienteId,
      nomeCliente: sql<string | null>`coalesce(${clienti.nome}, ${fatture.nomeCliente})`,
      totaleNetto: fatture.totaleNettoCentesimi,
      totaleLordo: fatture.totaleLordoCentesimi,
      incassata: fatture.incassata,
      righe: sql<number>`(select count(*)::int from righe_fattura r where r.fattura_id = ${fatture.id})`,
      collegate: sql<number>`(select count(*)::int from righe_fattura r where r.fattura_id = ${fatture.id} and r.servizio_id is not null)`,
    })
    .from(fatture)
    .leftJoin(clienti, eq(fatture.clienteId, clienti.id))
    .orderBy(desc(fatture.data), desc(fatture.id));
}

export async function fattura(id: number) {
  const [riga] = await db
    .select({ fattura: fatture, nomeCliente: clienti.nome })
    .from(fatture)
    .leftJoin(clienti, eq(fatture.clienteId, clienti.id))
    .where(eq(fatture.id, id));
  if (!riga) return null;
  const [righe, serviziCliente] = await Promise.all([
    db
      .select({
        id: righeFattura.id,
        descrizione: righeFattura.descrizione,
        quantita: righeFattura.quantita,
        prezzoUnitario: righeFattura.prezzoUnitarioCentesimi,
        importo: righeFattura.importoNettoCentesimi,
        servizioId: righeFattura.servizioId,
        nomeServizio: servizi.nome,
      })
      .from(righeFattura)
      .leftJoin(servizi, eq(righeFattura.servizioId, servizi.id))
      .where(eq(righeFattura.fatturaId, id))
      .orderBy(asc(righeFattura.posizione)),
    riga.fattura.clienteId
      ? db
          .select({ id: servizi.id, nome: servizi.nome, tipo: servizi.tipo })
          .from(servizi)
          .where(eq(servizi.clienteId, riga.fattura.clienteId))
          .orderBy(asc(servizi.nome))
      : Promise.resolve([]),
  ]);
  return { ...riga, righe, serviziCliente };
}

/** La coda «Da verificare»: i servizi da confermare e quello che serve per sceglierli. */
export async function codaVerifica() {
  const oggi = oggiIso();
  const [tutti, salvati, elencoClienti, elencoFornitori, [{ oggiConfermati }]] = await Promise.all([
    tuttiIServizi(oggi),
    // Importi e «compreso in» come sono salvati: se nella coda «Lo fatturo» torna a Sì,
    // il prezzo di prima è ancora lì.
    db
      .select({
        id: servizi.id,
        compresoInId: servizi.compresoInId,
        prezzoCentesimi: servizi.prezzoCentesimi,
        prezzoCiclo: servizi.prezzoCiclo,
        costoCentesimi: servizi.costoCentesimi,
        costoCiclo: servizi.costoCiclo,
      })
      .from(servizi)
      .where(eq(servizi.daVerificare, true)),
    db.select({ id: clienti.id, nome: clienti.nome, interno: clienti.interno }).from(clienti).orderBy(asc(clienti.nome)),
    db.select({ id: fornitori.id, nome: fornitori.nome }).from(fornitori).orderBy(asc(fornitori.nome)),
    db
      .select({ oggiConfermati: count() })
      .from(servizi)
      .where(gte(servizi.verificato, inizioGiornoRoma())),
  ]);
  // In cosa può essere compreso: i servizi attivi dello stesso cliente.
  const perCliente = new Map<number, [number, string][]>();
  for (const s of tutti) {
    if (s.clienteId === null || s.statoVero === "disdetto") continue;
    perCliente.set(s.clienteId, [
      ...(perCliente.get(s.clienteId) ?? []),
      [s.id, `${s.nome} · ${TIPI_SERVIZIO[s.tipo].toLowerCase()}`],
    ]);
  }
  return {
    oggi,
    servizi: tutti.filter((s) => s.daVerificare),
    salvati: new Map(salvati.map((s) => [s.id, s])),
    clienti: elencoClienti,
    fornitori: elencoFornitori,
    compresoIn: Object.fromEntries(perCliente),
    oggiConfermati: Number(oggiConfermati),
  };
}

export async function ultimeImportazioni() {
  return db.select().from(importazioni).orderBy(desc(importazioni.iniziata)).limit(5);
}

export async function conteggi() {
  const [c, s, sv, d, v] = await Promise.all([
    db.$count(clienti),
    db.$count(servizi),
    db.$count(server),
    db.$count(servizi, eq(servizi.tipo, "dominio")),
    db.$count(servizi, and(eq(servizi.daVerificare, true))),
  ]);
  return { clienti: c, servizi: s, server: sv, domini: d, daVerificare: v };
}

export { annuo };


/** Pacchetti ore e attività di un cliente, per la sua scheda. */
export async function oreCliente(clienteId: number) {
  const [pacchetti, attivita] = await Promise.all([leggiPacchetti(db, { clienteId }), leggiAttivita(db, { clienteId })]);
  return { pacchetti, attivita };
}

/** La pagina «Ore»: tutti i pacchetti e tutte le attività, con quello che serve per modificarle. */
export async function paginaOre() {
  const oggi = oggiIso();
  const [pacchetti, attivita, elencoServizi] = await Promise.all([
    leggiPacchetti(db),
    leggiAttivita(db),
    tuttiIServizi(oggi),
  ]);
  return { oggi, pacchetti: conSaldo(pacchetti, oggi), attivita, servizi: elencoServizi };
}

/** Un pacchetto con le sue attività e quelle degli altri pacchetti del cliente (per spostarle). */
export async function schedaPacchetto(id: number) {
  const oggi = oggiIso();
  const [p] = await leggiPacchetti(db, { id });
  if (!p) return null;
  const [pacchetti, attivita, elencoServizi] = await Promise.all([
    leggiPacchetti(db, { clienteId: p.clienteId }),
    leggiAttivita(db, { clienteId: p.clienteId }),
    tuttiIServizi(oggi).then((tutti) => tutti.filter((s) => s.clienteId === p.clienteId)),
  ]);
  return { oggi, pacchetto: p, pacchetti, attivita, servizi: elencoServizi };
}

/**
 * Il riepilogo per il cliente: il pacchetto, le sue attività dalla più vecchia e le
 * ore rimaste. Solo quello che serve al cliente: niente prezzi, note o fatture.
 */
export async function riepilogoPacchetto(id: number) {
  const oggi = oggiIso();
  const [[p], elenco] = await Promise.all([leggiPacchetti(db, { id }), leggiAttivita(db, { pacchettoId: id })]);
  if (!p) return null;
  const attivita = elenco.toReversed().map((a) => ({
    id: a.id,
    data: a.data,
    descrizione: a.descrizione,
    minuti: a.minuti,
    sito: a.nomeServizio ? (sitoDi(a.nomeServizio) ?? a.nomeServizio) : null,
  }));
  const pacchetto = { nomeCliente: p.nomeCliente, minuti: p.minuti, acquistato: p.acquistato, scadenza: p.scadenza };
  return { oggi, pacchetto, attivita, saldo: saldo(p, p.usati, oggi) };
}

export async function propostePacchettiOre() {
  return propostePacchetti(db);
}
