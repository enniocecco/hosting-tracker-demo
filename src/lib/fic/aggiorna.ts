import { eq } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { importazioni } from "@/db/schema";

import { applicaServiziRicavati } from "./applica";
import type { FonteFic } from "./fonte";
import { salvaDatiFic } from "./salva";
import { leggiClienti, leggiFatture } from "./tipi";

export interface EsitoAggiornamento {
  clienti: number;
  clientiNuovi: number;
  fatture: number;
  fattureNuove: number;
  righe: number;
  servizi: number;
  serviziNuovi: number;
}

/**
 * «Aggiorna da Fatture in Cloud»: legge tutti i clienti e tutte le fatture dalla
 * fonte, li salva e ne ricava i servizi. Dalla fonte si legge e basta. Ripeterlo non
 * crea doppioni: se si ferma a metà, la volta dopo riprende da capo.
 */
export async function aggiornaDaFic(db: Db, fonte: FonteFic, oggi: string): Promise<EsitoAggiornamento> {
  const [voce] = await db.insert(importazioni).values({ tipo: "fatture_in_cloud" }).returning();
  try {
    const [corpoClienti, corpoFatture] = await Promise.all([fonte.clienti(), fonte.fatture()]);
    const salvati = await salvaDatiFic(db, {
      clienti: leggiClienti(corpoClienti),
      fatture: leggiFatture(corpoFatture),
    });
    const ricavati = await applicaServiziRicavati(db, oggi);

    const esito: EsitoAggiornamento = {
      clienti: salvati.clientiNuovi + salvati.clientiAggiornati,
      clientiNuovi: salvati.clientiNuovi,
      fatture: salvati.fattureNuove + salvati.fattureAggiornate,
      fattureNuove: salvati.fattureNuove,
      righe: salvati.righe,
      servizi: ricavati.servizi,
      serviziNuovi: ricavati.nuovi,
    };
    await db
      .update(importazioni)
      .set({ finita: new Date(), esito: "ok", conteggi: { ...esito } })
      .where(eq(importazioni.id, voce.id));
    return esito;
  } catch (errore) {
    await db
      .update(importazioni)
      .set({ finita: new Date(), esito: (errore as Error).message.slice(0, 500) })
      .where(eq(importazioni.id, voce.id));
    throw errore;
  }
}
