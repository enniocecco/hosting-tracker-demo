import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import type { Db } from "@/db/connessione";
import { clienti, fatture, righeFattura } from "@/db/schema";

import { inCentesimi } from "../importi";
import type { ClienteFic, FatturaFic } from "./tipi";

/** Il nome per riconoscere lo stesso cliente: senza maiuscole, spazi e punteggiatura. */
function chiaveNome(nome: string): string {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "");
}

/** Quante righe per istruzione: abbastanza poche da stare nei limiti di Postgres. */
const BLOCCO = 300;

function aBlocchi<T>(elenco: readonly T[], quanti = BLOCCO): T[][] {
  const blocchi: T[][] = [];
  for (let i = 0; i < elenco.length; i += quanti) blocchi.push(elenco.slice(i, i + quanti));
  return blocchi;
}

export interface EsitoSalvataggio {
  clientiNuovi: number;
  clientiAggiornati: number;
  fattureNuove: number;
  fattureAggiornate: number;
  righe: number;
}

/**
 * Salva clienti e fatture di Fatture in Cloud. Si può ripetere quante volte si vuole:
 * la chiave è l'id di Fatture in Cloud, quindi niente doppioni.
 *
 * Dei clienti si aggiornano solo i dati anagrafici che arrivano (referente e note
 * restano quelli scritti qui); delle righe si conserva il collegamento ai servizi.
 */
export async function salvaDatiFic(
  db: Db,
  dati: { clienti: readonly ClienteFic[]; fatture: readonly FatturaFic[] },
): Promise<EsitoSalvataggio> {
  // Una fattura ripetuta nella risposta farebbe fallire l'upsert: vale l'ultima.
  const elencoFatture = [...new Map(dati.fatture.map((f) => [f.id, f])).values()];

  // I clienti che compaiono solo nelle fatture (per esempio non più in rubrica).
  const perId = new Map<string, ClienteFic>();
  for (const f of elencoFatture) {
    const c = f.cliente;
    if (!c?.id || perId.has(c.id)) continue;
    perId.set(c.id, {
      id: c.id,
      nome: c.nome ?? `Cliente ${c.id}`,
      partitaIva: c.partitaIva,
      codiceFiscale: c.codiceFiscale,
      email: c.email,
      telefono: null,
      indirizzo: null,
    });
  }
  for (const c of dati.clienti) perId.set(c.id, c);
  const tuttiClienti = [...perId.values()];

  const esistenti = new Set(
    tuttiClienti.length === 0
      ? []
      : (
          await db
            .select({ ficId: clienti.ficId })
            .from(clienti)
            .where(inArray(clienti.ficId, tuttiClienti.map((c) => c.id)))
        ).map((r) => r.ficId),
  );

  const idCliente = new Map<string, number>();
  for (const blocco of aBlocchi(tuttiClienti)) {
    const salvati = await db
      .insert(clienti)
      .values(
        blocco.map((c) => ({
          ficId: c.id,
          nome: c.nome,
          partitaIva: c.partitaIva,
          codiceFiscale: c.codiceFiscale,
          email: c.email,
          telefono: c.telefono,
          indirizzo: c.indirizzo,
        })),
      )
      .onConflictDoUpdate({
        target: clienti.ficId,
        set: {
          nome: sql`excluded.nome`,
          partitaIva: sql`coalesce(excluded.partita_iva, ${clienti.partitaIva})`,
          codiceFiscale: sql`coalesce(excluded.codice_fiscale, ${clienti.codiceFiscale})`,
          email: sql`coalesce(excluded.email, ${clienti.email})`,
          telefono: sql`coalesce(excluded.telefono, ${clienti.telefono})`,
          indirizzo: sql`coalesce(excluded.indirizzo, ${clienti.indirizzo})`,
          aggiornato: sql`now()`,
        },
      })
      .returning({ id: clienti.id, ficId: clienti.ficId });
    for (const r of salvati) if (r.ficId) idCliente.set(r.ficId, r.id);
  }

  // Clienti occasionali, senza id su Fatture in Cloud: si collegano per nome, e se
  // non c'è ancora nessuno con quel nome se ne crea uno «da verificare». Così anche
  // ripetendo l'import non si moltiplicano.
  const senzaId = elencoFatture.filter((f) => !f.cliente?.id && f.cliente?.nome);
  const idPerNome = new Map<string, number>();
  if (senzaId.length > 0) {
    const tutti = await db.select({ id: clienti.id, nome: clienti.nome }).from(clienti);
    for (const c of tutti) if (!idPerNome.has(chiaveNome(c.nome))) idPerNome.set(chiaveNome(c.nome), c.id);
    for (const f of senzaId) {
      const c = f.cliente!;
      const chiave = chiaveNome(c.nome!);
      if (idPerNome.has(chiave)) continue;
      const [nuovo] = await db
        .insert(clienti)
        .values({
          nome: c.nome!,
          partitaIva: c.partitaIva,
          codiceFiscale: c.codiceFiscale,
          email: c.email,
          daVerificare: true,
          note: "Cliente occasionale: nella fattura non c'è il suo id di Fatture in Cloud.",
        })
        .returning({ id: clienti.id });
      idPerNome.set(chiave, nuovo.id);
    }
  }
  const clienteDella = (f: FatturaFic): number | null => {
    if (f.cliente?.id) return idCliente.get(f.cliente.id) ?? null;
    if (f.cliente?.nome) return idPerNome.get(chiaveNome(f.cliente.nome)) ?? null;
    return null;
  };

  const fattureEsistenti = new Set<string>();
  for (const blocco of aBlocchi(elencoFatture.map((f) => f.id), 1000)) {
    const trovate = await db
      .select({ ficId: fatture.ficId })
      .from(fatture)
      .where(inArray(fatture.ficId, blocco));
    for (const r of trovate) fattureEsistenti.add(r.ficId);
  }

  const idFattura = new Map<string, number>();
  for (const blocco of aBlocchi(elencoFatture)) {
    const salvate = await db
      .insert(fatture)
      .values(
        blocco.map((f) => ({
          ficId: f.id,
          numero: f.numero,
          data: f.data,
          clienteId: clienteDella(f),
          ficClienteId: f.cliente?.id ?? null,
          nomeCliente: f.cliente?.nome ?? null,
          totaleNettoCentesimi: inCentesimi(f.totaleNetto),
          totaleLordoCentesimi: inCentesimi(f.totaleLordo),
          incassata: f.incassata,
          dataIncasso: f.dataIncasso,
        })),
      )
      .onConflictDoUpdate({
        target: fatture.ficId,
        set: {
          numero: sql`excluded.numero`,
          data: sql`excluded.data`,
          clienteId: sql`coalesce(excluded.cliente_id, ${fatture.clienteId})`,
          ficClienteId: sql`excluded.fic_cliente_id`,
          nomeCliente: sql`excluded.nome_cliente`,
          totaleNettoCentesimi: sql`excluded.totale_netto_centesimi`,
          totaleLordoCentesimi: sql`excluded.totale_lordo_centesimi`,
          incassata: sql`excluded.incassata`,
          dataIncasso: sql`excluded.data_incasso`,
          aggiornato: sql`now()`,
        },
      })
      .returning({ id: fatture.id, ficId: fatture.ficId });
    for (const r of salvate) idFattura.set(r.ficId, r.id);
  }

  const righe = elencoFatture.flatMap((f) =>
    f.righe.map((r, posizione) => ({
      fatturaId: idFattura.get(f.id)!,
      posizione,
      descrizione: r.descrizione,
      quantita: r.quantita,
      prezzoUnitarioCentesimi: inCentesimi(r.prezzoUnitario),
      importoNettoCentesimi: inCentesimi(r.importoNetto),
    })),
  );
  for (const blocco of aBlocchi(righe)) {
    await db
      .insert(righeFattura)
      .values(blocco)
      .onConflictDoUpdate({
        target: [righeFattura.fatturaId, righeFattura.posizione],
        set: {
          descrizione: sql`excluded.descrizione`,
          quantita: sql`excluded.quantita`,
          prezzoUnitarioCentesimi: sql`excluded.prezzo_unitario_centesimi`,
          importoNettoCentesimi: sql`excluded.importo_netto_centesimi`,
          aggiornato: sql`now()`,
        },
      });
  }

  // Le righe tolte da una fattura su Fatture in Cloud spariscono anche qui.
  for (const blocco of aBlocchi(elencoFatture, 500)) {
    const valori = sql.join(
      blocco.map((f) => sql`(${idFattura.get(f.id)!}::int, ${f.righe.length}::int)`),
      sql`, `,
    );
    await db.execute(sql`
      delete from righe_fattura r
      using (values ${valori}) as v(fattura_id, quante)
      where r.fattura_id = v.fattura_id and r.posizione >= v.quante
    `);
  }

  // Le fatture arrivate prima del loro cliente si collegano adesso.
  await db
    .update(fatture)
    .set({ clienteId: sql`(select c.id from clienti c where c.fic_id = ${fatture.ficClienteId})` })
    .where(and(isNull(fatture.clienteId), sql`${fatture.ficClienteId} is not null`));

  return {
    clientiNuovi: tuttiClienti.filter((c) => !esistenti.has(c.id)).length,
    clientiAggiornati: tuttiClienti.filter((c) => esistenti.has(c.id)).length,
    fattureNuove: elencoFatture.filter((f) => !fattureEsistenti.has(f.id)).length,
    fattureAggiornate: elencoFatture.filter((f) => fattureEsistenti.has(f.id)).length,
    righe: righe.length,
  };
}

export async function clientePerFic(db: Db, ficId: string) {
  const [riga] = await db.select().from(clienti).where(eq(clienti.ficId, ficId));
  return riga ?? null;
}
