import { asc, eq, sql } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { clienti, fatture, righeFattura, scarti, servizi } from "@/db/schema";

import { ricavaServizi, type FatturaDaRicavare } from "./ricava";

export interface EsitoRicavati {
  servizi: number;
  nuovi: number;
  righeCollegate: number;
}

/**
 * Ricava i servizi da tutte le fatture salvate e li scrive.
 *
 * Un servizio già creato si riconosce dalla chiave: finché è «da verificare» si
 * aggiorna tutto; dopo che l'utente l'ha controllato si sposta solo la prossima
 * fattura, e solo in avanti. I servizi eliminati dall'utente non tornano.
 *
 * La data calcolata dalle fatture è la prossima fattura. Solo per i domini vale
 * anche come scadenza presso il fornitore (si rinnovano ogni anno).
 */
export async function applicaServiziRicavati(db: Db, oggi: string): Promise<EsitoRicavati> {
  await unisciChiaviSenzaIdFic(db);
  const [elencoFatture, elencoRighe, elencoScarti] = await Promise.all([
    db
      .select({
        id: fatture.id,
        data: fatture.data,
        clienteId: fatture.clienteId,
        // L'id del cliente, non quello scritto nella fattura: una fattura senza id
        // (collegata per nome) deve finire negli stessi servizi delle altre.
        ficClienteId: sql<string | null>`coalesce(${clienti.ficId}, ${fatture.ficClienteId})`,
      })
      .from(fatture)
      .leftJoin(clienti, eq(clienti.id, fatture.clienteId))
      .orderBy(asc(fatture.data)),
    db
      .select({
        id: righeFattura.id,
        fatturaId: righeFattura.fatturaId,
        descrizione: righeFattura.descrizione,
        importoNettoCentesimi: righeFattura.importoNettoCentesimi,
      })
      .from(righeFattura)
      .orderBy(asc(righeFattura.fatturaId), asc(righeFattura.posizione)),
    db.select({ chiave: scarti.chiave }).from(scarti),
  ]);

  const perFattura = new Map<number, FatturaDaRicavare>();
  for (const f of elencoFatture) {
    perFattura.set(f.id, { data: f.data, clienteId: f.clienteId, ficClienteId: f.ficClienteId, righe: [] });
  }
  for (const r of elencoRighe) perFattura.get(r.fatturaId)?.righe.push(r);

  const ricavati = ricavaServizi(
    [...perFattura.values()],
    oggi,
    new Set(elencoScarti.map((s) => s.chiave)),
  );
  if (ricavati.length === 0) return { servizi: 0, nuovi: 0, righeCollegate: 0 };

  const prima = new Set(
    (
      await db
        .select({ chiave: servizi.chiaveImport })
        .from(servizi)
        .where(sql`${servizi.chiaveImport} like 'fattura:%'`)
    ).map((r) => r.chiave),
  );

  const idPerChiave = new Map<string, number>();
  for (let i = 0; i < ricavati.length; i += 200) {
    const blocco = ricavati.slice(i, i + 200);
    const daVerificare = sql`${servizi.daVerificare}`;
    const salvati = await db
      .insert(servizi)
      .values(
        blocco.map((r) => ({
          chiaveImport: r.chiave,
          clienteId: r.clienteId,
          tipo: r.tipo,
          nome: r.nome,
          prezzoCentesimi: r.prezzoCentesimi,
          prezzoCiclo: r.prezzoCiclo,
          dataInizio: r.primaFattura,
          prossimaFattura: r.prossimoRinnovo,
          prossimoRinnovo: r.tipo === "dominio" ? r.prossimoRinnovo : null,
          stato: r.stato,
          // Fatturato dall'utente: lo fattura e lo gestisce lui.
          fatturazione: r.stato === "attivo" ? ("si" as const) : null,
          gestione: r.stato === "attivo" ? ("io" as const) : null,
          fonte: "fattura" as const,
          daVerificare: true,
          note: r.note,
        })),
      )
      .onConflictDoUpdate({
        target: servizi.chiaveImport,
        set: {
          clienteId: sql`case when ${daVerificare} then excluded.cliente_id else ${servizi.clienteId} end`,
          tipo: sql`case when ${daVerificare} then excluded.tipo else ${servizi.tipo} end`,
          nome: sql`case when ${daVerificare} then excluded.nome else ${servizi.nome} end`,
          prezzoCentesimi: sql`case when ${daVerificare} then excluded.prezzo_centesimi else ${servizi.prezzoCentesimi} end`,
          prezzoCiclo: sql`case when ${daVerificare} then excluded.prezzo_ciclo else ${servizi.prezzoCiclo} end`,
          dataInizio: sql`case when ${daVerificare} then excluded.data_inizio else ${servizi.dataInizio} end`,
          // Un sito che sta ancora su un server non è «disdetto» solo perché non è
          // più fatturato: lì lo stato lo decide il server (o l'utente), non l'import.
          stato: sql`case when ${daVerificare} and ${servizi.serverId} is null then excluded.stato else ${servizi.stato} end`,
          note: sql`case when ${daVerificare} then excluded.note else ${servizi.note} end`,
          prossimaFattura: sql`case when ${daVerificare} or ${servizi.prossimaFattura} is null or excluded.prossima_fattura > ${servizi.prossimaFattura} then excluded.prossima_fattura else ${servizi.prossimaFattura} end`,
          prossimoRinnovo: sql`case when excluded.prossimo_rinnovo is not null and (${daVerificare} or ${servizi.prossimoRinnovo} is null or excluded.prossimo_rinnovo > ${servizi.prossimoRinnovo}) then excluded.prossimo_rinnovo else ${servizi.prossimoRinnovo} end`,
          // Quello che l'utente ha già scelto resta.
          fatturazione: sql`coalesce(${servizi.fatturazione}, excluded.fatturazione)`,
          gestione: sql`coalesce(${servizi.gestione}, excluded.gestione)`,
          aggiornato: sql`now()`,
        },
      })
      .returning({ id: servizi.id, chiave: servizi.chiaveImport });
    for (const s of salvati) if (s.chiave) idPerChiave.set(s.chiave, s.id);
  }

  // Le righe si collegano al loro servizio, se l'utente non le ha già collegate a mano.
  const coppie = ricavati.flatMap((r) =>
    r.righe.map((riga) => [riga, idPerChiave.get(r.chiave)!] as const),
  );
  let righeCollegate = 0;
  for (let i = 0; i < coppie.length; i += 500) {
    const valori = sql.join(
      coppie.slice(i, i + 500).map(([riga, servizio]) => sql`(${riga}::int, ${servizio}::int)`),
      sql`, `,
    );
    const esito = await db.execute(sql`
      update righe_fattura r set servizio_id = v.servizio_id
      from (values ${valori}) as v(riga_id, servizio_id)
      where r.id = v.riga_id and r.servizio_id is null
    `);
    righeCollegate += Number((esito as { rowCount?: number }).rowCount ?? 0);
  }

  return {
    servizi: ricavati.length,
    nuovi: ricavati.filter((r) => !prima.has(r.chiave)).length,
    righeCollegate,
  };
}

/**
 * Prima le fatture senza id cliente davano chiavi «fattura:c<id>:…» anche quando il
 * cliente un id su Fatture in Cloud ce l'ha: così le stesse righe facevano due servizi.
 * Qui quelle chiavi passano all'id del cliente. Se il servizio con la chiave giusta
 * c'è già, gli si spostano le righe e il doppione si toglie, ma solo se è ancora «da
 * verificare» e non è su un server; altrimenti resta com'è, perché l'utente l'ha toccato.
 */
async function unisciChiaviSenzaIdFic(db: Db): Promise<void> {
  const vecchie = sql`
    select s.id, s.da_verificare, s.server_id,
      'fattura:' || c.fic_id || substr(s.chiave_import, length('fattura:c' || c.id) + 1) as nuova
    from servizi s
    join clienti c on s.chiave_import like 'fattura:c' || c.id || ':%'
    where c.fic_id is not null`;
  // Un doppione: le righe vanno al servizio con la chiave giusta.
  await db.execute(sql`
    update righe_fattura r set servizio_id = t.id
    from (${vecchie}) v join servizi t on t.chiave_import = v.nuova
    where r.servizio_id = v.id and v.da_verificare and v.server_id is null`);
  await db.execute(sql`
    delete from servizi s using (${vecchie}) v, servizi t
    where s.id = v.id and t.chiave_import = v.nuova and v.da_verificare and v.server_id is null`);
  // Nessun doppione: cambia solo la chiave.
  await db.execute(sql`
    update servizi s set chiave_import = v.nuova
    from (${vecchie}) v
    where s.id = v.id and not exists (select 1 from servizi t where t.chiave_import = v.nuova)`);
  // Un servizio eliminato dall'utente resta eliminato anche con la chiave nuova.
  await db.execute(sql`
    insert into scarti (chiave)
    select 'fattura:' || c.fic_id || substr(x.chiave, length('fattura:c' || c.id) + 1)
    from scarti x join clienti c on x.chiave like 'fattura:c' || c.id || ':%'
    where c.fic_id is not null
    on conflict do nothing`);
}
