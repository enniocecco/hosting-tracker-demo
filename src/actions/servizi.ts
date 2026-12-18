"use server";

import { eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import {
  ciclo,
  clienti,
  fatturazione,
  fonte,
  pagatore,
  parte,
  scarti,
  servizi,
  statoServizio,
  tipoServizio,
  type Ciclo,
} from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import {
  data,
  ErroreCampo,
  importo,
  intero,
  riferimento,
  scelta,
  spunta,
  testo,
  voce1Password,
  type StatoModulo,
} from "@/lib/moduli";

import { aggiornaPagine, comeStato, idValido } from "./comune";

/** Lo spazio si scrive in GB o MB: `12`, `12 GB`, `850 MB`. Si salva in MB. */
function spazioMb(dati: FormData, nome: string, etichetta: string): number | null {
  const valore = String(dati.get(nome) ?? "").trim().toLowerCase().replace(",", ".");
  if (!valore) return null;
  const m = valore.match(/^(\d+(?:\.\d+)?)\s*(gb|mb|g|m)?$/);
  if (!m) throw new ErroreCampo(`${etichetta}: scrivi per esempio 12 GB o 850 MB.`);
  const numero = Number(m[1]);
  return Math.round(m[2]?.startsWith("m") ? numero : numero * 1024);
}

/** L'importo e ogni quanto: senza importo il ciclo non conta; con l'importo, se manca, è annuale. */
function cicloDi(centesimi: number | null, scelto: Ciclo | null): Ciclo | null {
  if (centesimi === null) return null;
  return scelto ?? "annuale";
}

function leggi(dati: FormData) {
  const tipo = scelta(dati, "tipo", tipoServizio.enumValues, { obbligatorio: true, etichetta: "il tipo" })!;
  const registrarId = riferimento(dati, "registrarId");
  const costoCentesimi = importo(dati, "costoCentesimi", "Costo per me");
  const prezzoCentesimi = importo(dati, "prezzoCentesimi", "Quanto fatturo");
  return {
    clienteId: riferimento(dati, "clienteId"),
    tipo,
    nome: testo(dati, "nome", { obbligatorio: true, etichetta: "il nome" })!,
    // Per i domini il fornitore è il registrar: un campo solo.
    fornitoreId: tipo === "dominio" ? (registrarId ?? riferimento(dati, "fornitoreId")) : riferimento(dati, "fornitoreId"),
    serverId: riferimento(dati, "serverId"),
    voce1Password: voce1Password(dati),
    // I campi che le scelte nascondono arrivano lo stesso e si salvano come sono:
    // se la scelta torna indietro, si ritrovano (lib/visibili).
    gestione: scelta(dati, "gestione", parte.enumValues),
    gestoreNome: testo(dati, "gestoreNome"),
    intestatario: scelta(dati, "intestatario", parte.enumValues),
    intestatarioNome: testo(dati, "intestatarioNome"),
    account: scelta(dati, "account", parte.enumValues),
    accountNome: testo(dati, "accountNome"),
    pagaFornitore: scelta(dati, "pagaFornitore", pagatore.enumValues),
    fatturazione: scelta(dati, "fatturazione", fatturazione.enumValues),
    compresoInId: riferimento(dati, "compresoInId"),
    prossimaFattura: data(dati, "prossimaFattura", "Prossima fattura"),
    registrarId,
    nameserver: testo(dati, "nameserver"),
    dnsPresso: testo(dati, "dnsPresso"),
    ipSito: testo(dati, "ipSito"),
    mx: testo(dati, "mx"),
    postaPresso: testo(dati, "postaPresso"),
    utenteServer: testo(dati, "utenteServer"),
    spazioUsatoMb: spazioMb(dati, "spazioUsato", "Spazio usato"),
    quotaMb: spazioMb(dati, "quota", "Quota"),
    php: testo(dati, "php"),
    cms: testo(dati, "cms"),
    cmsVersione: testo(dati, "cmsVersione"),
    databaseN: intero(dati, "databaseN", "Database"),
    caselle: intero(dati, "caselle", "Caselle"),
    costoCentesimi,
    costoCiclo: cicloDi(costoCentesimi, scelta(dati, "costoCiclo", ciclo.enumValues)),
    prezzoCentesimi,
    prezzoCiclo: cicloDi(prezzoCentesimi, scelta(dati, "prezzoCiclo", ciclo.enumValues)),
    dataInizio: data(dati, "dataInizio", "Inizio"),
    prossimoRinnovo: data(dati, "prossimoRinnovo", "Scadenza"),
    stato: scelta(dati, "stato", statoServizio.enumValues) ?? "attivo",
    rinnovoAutomatico: spunta(dati, "rinnovoAutomatico"),
    fonte: scelta(dati, "fonte", fonte.enumValues) ?? "manuale",
    daVerificare: spunta(dati, "daVerificare"),
    note: testo(dati, "note"),
  };
}

export async function salvaServizio(id: number | null, _prima: StatoModulo, dati: FormData): Promise<StatoModulo> {
  await richiediAccesso();
  let destinazione: number;
  try {
    const valori = leggi(dati);
    if (id) {
      await db.update(servizi).set(valori).where(eq(servizi.id, idValido(id)));
      destinazione = id;
    } else {
      const [nuovo] = await db.insert(servizi).values(valori).returning({ id: servizi.id });
      destinazione = nuovo.id;
    }
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  if (id) return { errore: null, salvato: Date.now() };
  redirect(`/servizi/${destinazione}`);
}

export async function eliminaServizio(id: number): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    const [eliminato] = await db
      .delete(servizi)
      .where(eq(servizi.id, idValido(id)))
      .returning({ chiave: servizi.chiaveImport });
    // Creato in automatico: il prossimo import non deve ricrearlo.
    if (eliminato?.chiave) await db.insert(scarti).values({ chiave: eliminato.chiave }).onConflictDoNothing();
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect("/servizi");
}

/** «Confermo»: toglie il segno «da verificare» senza aprire il modulo. */
export async function segnaVerificato(id: number): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    await db
      .update(servizi)
      .set({ daVerificare: false, verificato: new Date() })
      .where(eq(servizi.id, idValido(id)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
}

/** Le scelte della coda «Da verificare». `undefined` lascia il campo com'è. */
export interface Scelte {
  gestione?: string | null;
  account?: string | null;
  pagaFornitore?: string | null;
  fatturazione?: string | null;
  compresoInId?: number | null;
  prezzoCentesimi?: number | null;
  prezzoCiclo?: string | null;
  costoCentesimi?: number | null;
  costoCiclo?: string | null;
  clienteId?: number | null;
  /** «È mio»: va al cliente «Cose mie». */
  mio?: boolean;
  /** «Disdetto»: non c'è più. */
  disdetto?: boolean;
}

function valida<T extends string>(valore: string | null | undefined, ammessi: readonly T[]): T | null | undefined {
  if (valore === undefined) return undefined;
  if (valore === null || valore === "") return null;
  if (!(ammessi as readonly string[]).includes(valore)) throw new ErroreCampo("Scelta non valida.");
  return valore as T;
}

function numero(valore: number | null | undefined): number | null | undefined {
  if (valore === undefined || valore === null) return valore;
  if (!Number.isInteger(valore) || valore < 0) throw new ErroreCampo("Numero non valido.");
  return valore;
}

/** Il cliente per le cose dell'utente: c'è una volta sola, si crea al primo «È mio». */
async function clienteInterno(): Promise<number> {
  const [c] = await db.select({ id: clienti.id }).from(clienti).where(eq(clienti.interno, true)).limit(1);
  if (c) return c.id;
  const [nuovo] = await db
    .insert(clienti)
    .values({ nome: "Cose mie", interno: true })
    .returning({ id: clienti.id });
  return nuovo.id;
}

async function valoriDa(scelte: Scelte) {
  const valori: Partial<typeof servizi.$inferInsert> = {
    gestione: valida(scelte.gestione, parte.enumValues),
    account: valida(scelte.account, parte.enumValues),
    pagaFornitore: valida(scelte.pagaFornitore, pagatore.enumValues),
    fatturazione: valida(scelte.fatturazione, fatturazione.enumValues),
    compresoInId: numero(scelte.compresoInId),
    prezzoCentesimi: numero(scelte.prezzoCentesimi),
    prezzoCiclo: valida(scelte.prezzoCiclo, ciclo.enumValues),
    costoCentesimi: numero(scelte.costoCentesimi),
    costoCiclo: valida(scelte.costoCiclo, ciclo.enumValues),
    clienteId: numero(scelte.clienteId),
    daVerificare: false,
    verificato: new Date(),
  };
  // Senza importo il ciclo non conta; con l'importo e senza ciclo è annuale.
  if (valori.prezzoCentesimi !== undefined) valori.prezzoCiclo = cicloDi(valori.prezzoCentesimi, valori.prezzoCiclo ?? null);
  if (valori.costoCentesimi !== undefined) valori.costoCiclo = cicloDi(valori.costoCentesimi, valori.costoCiclo ?? null);
  if (scelte.mio) valori.clienteId = await clienteInterno();
  if (scelte.disdetto) valori.stato = "disdetto";
  // Via i campi non toccati: restano come sono.
  return Object.fromEntries(Object.entries(valori).filter(([, v]) => v !== undefined)) as typeof valori;
}

/**
 * «Applica ai N» della coda: più gruppi di servizi, ognuno con le sue scelte, in una
 * volta sola (un aggiornamento delle pagine invece di uno per servizio).
 */
export async function confermaMolti(gruppi: { ids: number[]; scelte: Scelte }[]): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    if (gruppi.length > 100) throw new ErroreCampo("Troppi gruppi insieme.");
    for (const { ids, scelte } of gruppi) {
      const validi = [...new Set(ids.map(idValido))].slice(0, 500);
      if (validi.length === 0) continue;
      await db.update(servizi).set(await valoriDa(scelte)).where(inArray(servizi.id, validi));
    }
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
}

/**
 * Il prezzo («quanto fatturo») o il costo cambiato nella riga di una tabella, senza
 * aprire il servizio. `null` toglie l'importo.
 */
export async function cambiaImporto(
  id: number,
  campo: "prezzo" | "costo",
  centesimi: number | null,
  cicloScelto: string | null,
): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    const importo = numero(centesimi) ?? null;
    const valore = cicloDi(importo, valida(cicloScelto, ciclo.enumValues) ?? null);
    const valori =
      campo === "prezzo"
        ? { prezzoCentesimi: importo, prezzoCiclo: valore }
        : campo === "costo"
          ? { costoCentesimi: importo, costoCiclo: valore }
          : null;
    if (!valori) throw new ErroreCampo("Campo non valido.");
    await db.update(servizi).set(valori).where(eq(servizi.id, idValido(id)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
}
