import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "@/db/connessione";
import { clienti, fatture, righeFattura, scarti, server, servizi } from "@/db/schema";
import { applicaServiziRicavati } from "@/lib/fic/applica";
import { salvaDatiFic } from "@/lib/fic/salva";
import { leggiClienti, leggiFatture, type ClienteFic, type FatturaFic } from "@/lib/fic/tipi";

import { databaseDiProva } from "./db";

const OGGI = "2026-12-12";

const CLIENTI: ClienteFic[] = [
  {
    id: "100",
    nome: "Pasticceria Prova",
    partitaIva: "00000000001",
    codiceFiscale: null,
    email: "info@pasticceria-prova.it",
    telefono: null,
    indirizzo: null,
  },
];

function fattura(id: string, data: string, righe: FatturaFic["righe"], clienteId = "100"): FatturaFic {
  return {
    id,
    numero: id,
    data,
    cliente: { id: clienteId, nome: `Cliente ${clienteId}`, partitaIva: null, codiceFiscale: null, email: null },
    totaleNetto: righe.reduce((s, r) => s + r.importoNetto, 0),
    totaleLordo: 0,
    incassata: true,
    dataIncasso: data,
    righe,
  };
}

const riga = (descrizione: string, importoNetto: number) => ({
  descrizione,
  quantita: 1,
  prezzoUnitario: importoNetto,
  importoNetto,
});

const FATTURE: FatturaFic[] = [
  fattura("f1", "2024-11-20", [riga("Rinnovo hosting pasticceria-prova.it", 120), riga("Nuovo logo", 300)]),
  fattura("f2", "2025-11-19", [riga("Rinnovo hosting pasticceria-prova.it", 150)]),
  // Un cliente che non è nella rubrica: arriva solo con la fattura.
  fattura("f3", "2026-05-02", [riga("Dominio bottega-finta.com", 25.5)], "300"),
];

describe("lettura delle risposte", () => {
  it("scarta le voci senza id o senza data e corregge i tipi", () => {
    expect(leggiClienti({ clienti: [{ id: 5, nome: " Bar " }, { nome: "senza id" }] })).toEqual([
      {
        id: "5",
        nome: "Bar",
        partitaIva: null,
        codiceFiscale: null,
        email: null,
        telefono: null,
        indirizzo: null,
      },
    ]);
    const lette = leggiFatture({
      fatture: [
        { id: 1, data: "2026-01-01", totaleNetto: "10.5", righe: [{ descrizione: "x", importoNetto: 10.5 }] },
        { id: 2, data: "01/01/2026" },
      ],
    });
    expect(lette).toHaveLength(1);
    expect(lette[0]).toMatchObject({ id: "1", totaleNetto: 10.5, incassata: false, cliente: null });
    expect(lette[0].righe[0].quantita).toBe(1);
    expect(() => leggiFatture({ errore: "x" })).toThrow();
  });
});

describe("import da Fatture in Cloud", () => {
  let db: Db;
  beforeEach(async () => {
    db = await databaseDiProva();
  });

  it("si può ripetere senza creare doppioni", async () => {
    const primo = await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    expect(primo).toMatchObject({ clientiNuovi: 2, fattureNuove: 3, righe: 4 });

    const secondo = await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    expect(secondo).toMatchObject({ clientiNuovi: 0, clientiAggiornati: 2, fattureNuove: 0, fattureAggiornate: 3 });

    expect(await db.$count(clienti)).toBe(2);
    expect(await db.$count(fatture)).toBe(3);
    expect(await db.$count(righeFattura)).toBe(4);

    const [f3] = await db.select().from(fatture).where(eq(fatture.ficId, "f3"));
    expect(f3.totaleNettoCentesimi).toBe(2550);
    const [cliente300] = await db.select().from(clienti).where(eq(clienti.ficId, "300"));
    expect(f3.clienteId).toBe(cliente300.id);
  });

  it("conserva referente, note e i dati che non arrivano", async () => {
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: [] });
    await db
      .update(clienti)
      .set({ referente: "Anna", note: "Paga a 30 giorni", telefono: "000 000" })
      .where(eq(clienti.ficId, "100"));
    await salvaDatiFic(db, { clienti: [{ ...CLIENTI[0], nome: "Pasticceria Prova Srl" }], fatture: [] });
    const [c] = await db.select().from(clienti).where(eq(clienti.ficId, "100"));
    expect(c).toMatchObject({
      nome: "Pasticceria Prova Srl",
      referente: "Anna",
      note: "Paga a 30 giorni",
      telefono: "000 000",
    });
  });

  it("toglie le righe sparite e tiene i collegamenti ai servizi", async () => {
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    const [s] = await db
      .insert(servizi)
      .values({ tipo: "altro", nome: "Logo" })
      .returning();
    const [f1] = await db.select().from(fatture).where(eq(fatture.ficId, "f1"));
    await db.update(righeFattura).set({ servizioId: s.id }).where(eq(righeFattura.fatturaId, f1.id));

    const modificata = { ...FATTURE[0], righe: [riga("Rinnovo hosting pasticceria-prova.it", 130)] };
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: [modificata, ...FATTURE.slice(1)] });

    const righe = await db.select().from(righeFattura).where(eq(righeFattura.fatturaId, f1.id));
    expect(righe).toHaveLength(1);
    expect(righe[0]).toMatchObject({ importoNettoCentesimi: 13000, servizioId: s.id });
  });

  it("ricava i servizi una volta sola e rispetta le correzioni dell'utente", async () => {
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    const primo = await applicaServiziRicavati(db, OGGI);
    expect(primo).toMatchObject({ servizi: 2, nuovi: 2, righeCollegate: 3 });

    const secondo = await applicaServiziRicavati(db, OGGI);
    expect(secondo).toMatchObject({ servizi: 2, nuovi: 0, righeCollegate: 0 });
    expect(await db.$count(servizi)).toBe(2);

    const [hosting] = await db
      .select()
      .from(servizi)
      .where(eq(servizi.chiaveImport, "fattura:100:hosting:pasticceria-prova.it"));
    expect(hosting).toMatchObject({
      tipo: "hosting",
      prezzoCentesimi: 15000,
      prezzoCiclo: "annuale",
      // La data dalle fatture è la prossima fattura, non una scadenza presso il fornitore.
      prossimaFattura: "2026-11-19",
      prossimoRinnovo: null,
      fatturazione: "si",
      gestione: "io",
      fonte: "fattura",
      daVerificare: true,
    });

    // L'utente lo controlla, corregge il prezzo e dice che lo gestisce un altro; poi arriva la fattura del 2026.
    await db
      .update(servizi)
      .set({ daVerificare: false, prezzoCentesimi: 16000, nome: "Hosting Pasticceria", gestione: "altri" })
      .where(eq(servizi.id, hosting.id));
    await salvaDatiFic(db, {
      clienti: CLIENTI,
      fatture: [...FATTURE, fattura("f4", "2026-11-25", [riga("Rinnovo hosting pasticceria-prova.it", 170)])],
    });
    await applicaServiziRicavati(db, OGGI);
    const [dopo] = await db.select().from(servizi).where(eq(servizi.id, hosting.id));
    expect(dopo).toMatchObject({
      nome: "Hosting Pasticceria",
      prezzoCentesimi: 16000,
      prossimaFattura: "2027-11-25",
      gestione: "altri",
      daVerificare: false,
    });
  });

  it("non segna disdetto un sito che sta ancora su un server", async () => {
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    await applicaServiziRicavati(db, OGGI);
    const [srv] = await db.insert(server).values({ nome: "Server di prova", ip: "192.0.2.1" }).returning();
    await db
      .update(servizi)
      .set({ serverId: srv.id })
      .where(eq(servizi.chiaveImport, "fattura:100:hosting:pasticceria-prova.it"));

    // Un anno senza fatture: il dominio senza server diventa disdetto, il sito no.
    await applicaServiziRicavati(db, "2028-01-01");
    const [hosting] = await db
      .select()
      .from(servizi)
      .where(eq(servizi.chiaveImport, "fattura:100:hosting:pasticceria-prova.it"));
    const [dominio] = await db
      .select()
      .from(servizi)
      .where(eq(servizi.chiaveImport, "fattura:300:dominio:bottega-finta.com"));
    expect(hosting.stato).toBe("attivo");
    expect(dominio.stato).toBe("disdetto");
  });

  it("una fattura senza id cliente finisce negli stessi servizi delle altre", async () => {
    const senzaId: FatturaFic = {
      ...fattura("f4", "2026-11-18", [riga("Rinnovo hosting pasticceria-prova.it", 160)]),
      cliente: { id: null, nome: "Pasticceria Prova", partitaIva: null, codiceFiscale: null, email: null },
    };
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: [...FATTURE, senzaId] });
    // Come capitava prima: un servizio a parte, con la chiave «c<id>» e la riga di f4.
    const [cliente] = await db.select().from(clienti).where(eq(clienti.ficId, "100"));
    const [f4] = await db.select().from(fatture).where(eq(fatture.ficId, "f4"));
    expect(f4.clienteId).toBe(cliente.id);
    const [doppione] = await db
      .insert(servizi)
      .values({
        chiaveImport: `fattura:c${cliente.id}:hosting:pasticceria-prova.it`,
        clienteId: cliente.id,
        tipo: "hosting",
        nome: "pasticceria-prova.it",
        fonte: "fattura",
        daVerificare: true,
      })
      .returning();
    await db.update(righeFattura).set({ servizioId: doppione.id }).where(eq(righeFattura.fatturaId, f4.id));

    await applicaServiziRicavati(db, OGGI);
    await applicaServiziRicavati(db, OGGI);
    const hosting = await db
      .select()
      .from(servizi)
      .where(and(eq(servizi.clienteId, cliente.id), eq(servizi.tipo, "hosting")));
    expect(hosting).toHaveLength(1);
    expect(hosting[0].chiaveImport).toBe("fattura:100:hosting:pasticceria-prova.it");
    expect(hosting[0].prezzoCentesimi).toBe(16000);
    expect(hosting[0].stato).toBe("attivo");
    expect(await db.$count(righeFattura, eq(righeFattura.servizioId, hosting[0].id))).toBe(3);
  });

  it("un servizio eliminato non torna con l'import successivo", async () => {
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: FATTURE });
    await applicaServiziRicavati(db, OGGI);
    const chiave = "fattura:300:dominio:bottega-finta.com";
    await db.delete(servizi).where(eq(servizi.chiaveImport, chiave));
    await db.insert(scarti).values({ chiave });
    await applicaServiziRicavati(db, OGGI);
    expect(await db.$count(servizi, eq(servizi.chiaveImport, chiave))).toBe(0);
  });
});

describe("clienti occasionali", () => {
  it("si collegano per nome e non si moltiplicano", async () => {
    const db = await databaseDiProva();
    const senzaId: FatturaFic = {
      ...fattura("f9", "2026-03-01", [riga("Consulenza", 100)]),
      cliente: { id: null, nome: "Mario Bianchi", partitaIva: null, codiceFiscale: null, email: null },
    };
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: [senzaId] });
    await salvaDatiFic(db, { clienti: CLIENTI, fatture: [senzaId] });
    const trovati = await db.select().from(clienti).where(eq(clienti.nome, "Mario Bianchi"));
    expect(trovati).toHaveLength(1);
    expect(trovati[0].daVerificare).toBe(true);
    const [f] = await db.select().from(fatture).where(eq(fatture.ficId, "f9"));
    expect(f.clienteId).toBe(trovati[0].id);
  });
});
