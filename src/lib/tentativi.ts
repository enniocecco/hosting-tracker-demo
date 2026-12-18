import { eq, sql } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { tentativiAccesso } from "@/db/schema";

/*
 * Freno a chi prova a indovinare la password.
 *
 * Il conto sta nel database, così vale per tutte le istanze di Vercel e non si
 * azzera a ogni riavvio. Cinque tentativi per indirizzo ogni quarto d'ora, e un
 * tetto per tutti insieme contro chi prova da tanti indirizzi.
 */

export const TENTATIVI_PER_INDIRIZZO = 5;
export const TENTATIVI_TOTALI = 100;
export const ATTESA_MS = 15 * 60_000;
const TUTTI = "*";

/** Un IPv6 cambia a piacere nella seconda metà: conta solo la prima. */
export function chiBussa(intestazione: string | null): string {
  const ip = intestazione?.split(",")[0].trim() || "sconosciuto";
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip;
}

async function conta(db: Db, chi: string, limite: number, adesso: Date): Promise<number> {
  const scade = new Date(adesso.getTime() + ATTESA_MS);
  const t = tentativiAccesso;
  const scaduto = sql`${t.scade} <= ${adesso.toISOString()}::timestamptz`;
  const bloccato = sql`${t.quanti} > ${limite}`;
  const [riga] = await db
    .insert(t)
    .values({ chi, quanti: 1, scade })
    .onConflictDoUpdate({
      target: t.chi,
      set: {
        quanti: sql`case when ${scaduto} then 1 when ${bloccato} then ${t.quanti} else ${t.quanti} + 1 end`,
        // Chi è già bloccato non allunga il blocco continuando a provare.
        scade: sql`case when ${scaduto} then ${scade.toISOString()}::timestamptz when ${bloccato} then ${t.scade} else ${scade.toISOString()}::timestamptz end`,
      },
    })
    .returning({ quanti: t.quanti, scade: t.scade });
  return riga.quanti > limite ? Math.max(0, riga.scade.getTime() - adesso.getTime()) : 0;
}

/**
 * Conta un tentativo prima di controllare la password. Restituisce quanti
 * millisecondi aspettare se sono troppi, altrimenti 0.
 */
export async function contaTentativo(db: Db, chi: string, adesso = new Date()): Promise<number> {
  const [perIndirizzo, totali] = await Promise.all([
    conta(db, chi, TENTATIVI_PER_INDIRIZZO, adesso),
    conta(db, TUTTI, TENTATIVI_TOTALI, adesso),
  ]);
  return Math.max(perIndirizzo, totali);
}

/** La password era giusta: l'indirizzo riparte da zero. */
export async function dimenticaTentativi(db: Db, chi: string): Promise<void> {
  await db.delete(tentativiAccesso).where(eq(tentativiAccesso.chi, chi));
}
