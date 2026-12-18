"use server";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import { righeFattura } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { oggiIso } from "@/lib/date";
import { aggiornaDaFic, type EsitoAggiornamento } from "@/lib/fic/aggiorna";
import { fonteCollegata } from "@/lib/fic/fonte";

import { aggiornaPagine, comeStato, idValido } from "./comune";

/** Collega una riga di fattura a un servizio (o la scollega con `null`). */
export async function collegaRiga(rigaId: number, servizioId: number | null): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    await db
      .update(righeFattura)
      .set({ servizioId: servizioId ? idValido(servizioId) : null })
      .where(eq(righeFattura.id, idValido(rigaId)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
}

export async function aggiornaFatture(): Promise<{ errore: string } | EsitoAggiornamento> {
  await richiediAccesso();
  const fonte = fonteCollegata();
  if (!fonte) return { errore: "Nessuna fonte collegata." };
  try {
    const esito = await aggiornaDaFic(db, fonte, oggiIso());
    aggiornaPagine();
    return esito;
  } catch (errore) {
    return comeStato(errore);
  }
}
