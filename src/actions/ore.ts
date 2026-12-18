"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import {
  aggiornaAttivita,
  confermaProposta,
  ErroreOre,
  inserisciAttivita,
  scartaProposta,
} from "@/db/ore";
import { attivita, pacchettiOre } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { dataValida, oggiIso } from "@/lib/date";
import { data, ErroreCampo, importo, riferimento, testo, type StatoModulo } from "@/lib/moduli";
import { leggiOre, leggiTempo, MASSIMO_MINUTI_ATTIVITA } from "@/lib/ore";

import { aggiornaPagine, comeStato, idValido } from "./comune";

type Esito = { errore: string } | void;

function comeEsito(errore: unknown): { errore: string } {
  return errore instanceof ErroreOre ? { errore: errore.message } : comeStato(errore);
}

export interface DatiAttivita {
  data: string;
  descrizione: string;
  /** Come l'ha scritto l'utente: «1:30», «45 min»… */
  tempo: string;
  servizioId: number | null;
}

function controlla(dati: DatiAttivita) {
  if (!dataValida(dati.data)) throw new ErroreCampo("La data non è valida.");
  const descrizione = String(dati.descrizione ?? "").trim().slice(0, 500);
  if (!descrizione) throw new ErroreCampo("Scrivi cosa hai fatto.");
  const minuti = leggiTempo(String(dati.tempo ?? ""));
  if (minuti === null) throw new ErroreCampo("Scrivi quanto tempo: 1:30, 45 min, 1,5…");
  if (Number.isNaN(minuti)) throw new ErroreCampo("Tempo: scrivi per esempio 1:30, 45 min o 1,5.");
  if (minuti <= 0 || minuti > MASSIMO_MINUTI_ATTIVITA) throw new ErroreCampo("Tempo: fra 1 minuto e 100 ore.");
  const servizioId = dati.servizioId === null || dati.servizioId === undefined ? null : idValido(dati.servizioId);
  return { data: dati.data, descrizione, minuti, servizioId };
}

/** «Aggiungi attività»: scala dal pacchetto scelto o, se non è scelto, da quello predefinito. */
export async function aggiungiAttivita(
  clienteId: number,
  pacchettoId: number | null,
  dati: DatiAttivita,
): Promise<{ errore: string } | { id: number; pacchettoId: number }> {
  await richiediAccesso();
  let creata: { id: number; pacchettoId: number };
  try {
    creata = await inserisciAttivita(
      db,
      {
        clienteId: idValido(clienteId),
        pacchettoId: pacchettoId === null ? null : idValido(pacchettoId),
        ...controlla(dati),
      },
      oggiIso(),
    );
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
  return { id: creata.id, pacchettoId: creata.pacchettoId };
}

export async function modificaAttivita(id: number, pacchettoId: number, dati: DatiAttivita): Promise<Esito> {
  await richiediAccesso();
  try {
    await aggiornaAttivita(db, idValido(id), { pacchettoId: idValido(pacchettoId), ...controlla(dati) });
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
}

export async function eliminaAttivita(id: number): Promise<Esito> {
  await richiediAccesso();
  try {
    await db.delete(attivita).where(eq(attivita.id, idValido(id)));
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
}

function leggiPacchetto(dati: FormData) {
  const clienteId = riferimento(dati, "clienteId");
  if (!clienteId) throw new ErroreCampo("Scegli il cliente.");
  const minuti = leggiOre(String(dati.get("ore") ?? ""));
  if (minuti === null) throw new ErroreCampo("Scrivi quante ore ha comprato.");
  if (Number.isNaN(minuti) || minuti <= 0 || minuti > 10_000 * 60) {
    throw new ErroreCampo("Ore comprate: scrivi un numero come 20 o 7,5.");
  }
  const acquistato = data(dati, "acquistato", "Comprato il");
  if (!acquistato) throw new ErroreCampo("Manca la data di acquisto.");
  const scadenza = data(dati, "scadenza", "Scadenza");
  if (scadenza && scadenza < acquistato) throw new ErroreCampo("La scadenza viene prima dell'acquisto.");
  return {
    clienteId,
    minuti,
    prezzoCentesimi: importo(dati, "prezzoCentesimi", "Prezzo"),
    acquistato,
    scadenza,
    fatturaId: riferimento(dati, "fatturaId"),
    note: testo(dati, "note"),
  };
}

export async function salvaPacchetto(id: number | null, _prima: StatoModulo, dati: FormData): Promise<StatoModulo> {
  await richiediAccesso();
  let destinazione: number;
  try {
    const valori = leggiPacchetto(dati);
    if (id) {
      const [prima] = await db.select({ clienteId: pacchettiOre.clienteId }).from(pacchettiOre).where(eq(pacchettiOre.id, idValido(id)));
      if (prima && prima.clienteId !== valori.clienteId && (await db.$count(attivita, eq(attivita.pacchettoId, id)))) {
        throw new ErroreCampo("Il pacchetto ha già delle attività: non può passare a un altro cliente.");
      }
      await db.update(pacchettiOre).set(valori).where(eq(pacchettiOre.id, idValido(id)));
      destinazione = id;
    } else {
      const [nuovo] = await db.insert(pacchettiOre).values(valori).returning({ id: pacchettiOre.id });
      destinazione = nuovo.id;
    }
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  if (id) return { errore: null, salvato: Date.now() };
  redirect(`/ore/${destinazione}`);
}

export async function eliminaPacchetto(id: number): Promise<Esito> {
  await richiediAccesso();
  let clienteId: number | undefined;
  try {
    const [eliminato] = await db
      .delete(pacchettiOre)
      .where(eq(pacchettiOre.id, idValido(id)))
      .returning({ clienteId: pacchettiOre.clienteId });
    clienteId = eliminato?.clienteId;
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
  redirect(clienteId ? `/clienti/${clienteId}` : "/ore");
}

/** «Chiudi»: le ore in più sono fatturate, o il pacchetto non serve più. «Riapri» lo rimette in conto. */
export async function chiudiPacchetto(id: number, chiudi: boolean): Promise<Esito> {
  await richiediAccesso();
  try {
    await db
      .update(pacchettiOre)
      .set({ chiuso: chiudi ? oggiIso() : null })
      .where(eq(pacchettiOre.id, idValido(id)));
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
}

/** Dalla coda «Da verificare»: la riga di fattura è davvero un pacchetto ore. */
export async function confermaPacchettoProposto(
  rigaId: number,
  scelte: { clienteId: number | null; ore: string; scadenza: string | null },
): Promise<Esito> {
  await richiediAccesso();
  try {
    if (!scelte.clienteId) throw new ErroreCampo("Scegli il cliente.");
    const minuti = leggiOre(scelte.ore);
    if (minuti === null || Number.isNaN(minuti) || minuti <= 0) throw new ErroreCampo("Ore: scrivi un numero come 20.");
    if (scelte.scadenza && !dataValida(scelte.scadenza)) throw new ErroreCampo("La scadenza non è valida.");
    await confermaProposta(db, idValido(rigaId), {
      clienteId: idValido(scelte.clienteId),
      minuti,
      scadenza: scelte.scadenza || null,
    });
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
}

/** «Non è un pacchetto»: la riga non si propone più. */
export async function scartaPacchettoProposto(rigaId: number): Promise<Esito> {
  await richiediAccesso();
  try {
    await scartaProposta(db, idValido(rigaId));
  } catch (errore) {
    return comeEsito(errore);
  }
  aggiornaPagine();
}
