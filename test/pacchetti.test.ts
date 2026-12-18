import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "@/db/connessione";
import {
  confermaProposta,
  conSaldo,
  inserisciAttivita,
  aggiornaAttivita,
  leggiAttivita,
  leggiPacchetti,
  propostePacchetti,
  scartaProposta,
} from "@/db/ore";
import { clienti, fatture, pacchettiOre, righeFattura, servizi } from "@/db/schema";

import { databaseDiProva } from "./db";

const OGGI = "2026-12-13";

let db: Db;
let forno: number;
let ottica: number;

beforeEach(async () => {
  db = await databaseDiProva();
  [{ id: forno }, { id: ottica }] = await db
    .insert(clienti)
    .values([{ nome: "Forno Aurora" }, { nome: "Ottica Sole" }])
    .returning({ id: clienti.id });
});

const attivitaDi = (clienteId: number, minuti: number, altro: Partial<Parameters<typeof inserisciAttivita>[1]> = {}) =>
  inserisciAttivita(
    db,
    { clienteId, pacchettoId: null, data: OGGI, descrizione: "Aggiornamento plugin", minuti, servizioId: null, ...altro },
    OGGI,
  );

describe("attività e pacchetti nel database", () => {
  it("scala dal più vecchio con ore, poi dal nuovo, e va sotto zero senza bloccare", async () => {
    const [vecchio, nuovo] = await db
      .insert(pacchettiOre)
      .values([
        { clienteId: forno, minuti: 120, acquistato: "2026-01-10" },
        { clienteId: forno, minuti: 600, acquistato: "2026-11-02" },
      ])
      .returning({ id: pacchettiOre.id });

    expect((await attivitaDi(forno, 90)).pacchettoId).toBe(vecchio.id);
    expect((await attivitaDi(forno, 60)).pacchettoId).toBe(vecchio.id); // 30 min rimasti: ci va ancora, poi è a -30
    expect((await attivitaDi(forno, 45)).pacchettoId).toBe(nuovo.id);

    const pacchetti = conSaldo(await leggiPacchetti(db, { clienteId: forno }), OGGI);
    expect(pacchetti.map((p) => [p.id, p.saldo.rimasti, p.saldo.inPiu, p.saldo.stato])).toEqual([
      [vecchio.id, -30, 30, "finito"],
      [nuovo.id, 555, 0, "attivo"],
    ]);
  });

  it("si può scegliere il pacchetto, ma solo uno del cliente", async () => {
    const [a, b] = await db
      .insert(pacchettiOre)
      .values([
        { clienteId: forno, minuti: 600, acquistato: "2026-01-10" },
        { clienteId: ottica, minuti: 600, acquistato: "2026-01-10" },
      ])
      .returning({ id: pacchettiOre.id });
    await expect(attivitaDi(forno, 30, { pacchettoId: b.id })).rejects.toThrow(/non è del cliente/);
    const fatta = await attivitaDi(forno, 30, { pacchettoId: a.id });
    await expect(
      aggiornaAttivita(db, fatta.id, { pacchettoId: b.id, data: OGGI, descrizione: "x", minuti: 30, servizioId: null }),
    ).rejects.toThrow(/stesso cliente/);
  });

  it("senza pacchetti aperti l'attività non si salva, e lo dice", async () => {
    await expect(attivitaDi(forno, 30)).rejects.toThrow(/pacchetto ore aperto/);
    await db.insert(pacchettiOre).values({ clienteId: forno, minuti: 600, acquistato: "2026-01-10", chiuso: "2026-06-01" });
    await expect(attivitaDi(forno, 30)).rejects.toThrow(/pacchetto ore aperto/);
  });

  it("il sito vale solo se è dello stesso cliente", async () => {
    await db.insert(pacchettiOre).values({ clienteId: forno, minuti: 600, acquistato: "2026-01-10" });
    const [suo, altrui] = await db
      .insert(servizi)
      .values([
        { clienteId: forno, tipo: "hosting", nome: "forno-aurora.it" },
        { clienteId: ottica, tipo: "hosting", nome: "ottica-sole.it" },
      ])
      .returning({ id: servizi.id });
    await attivitaDi(forno, 30, { servizioId: suo.id });
    await attivitaDi(forno, 30, { servizioId: altrui.id });
    const elenco = await leggiAttivita(db, { clienteId: forno });
    expect(elenco.map((a) => a.nomeServizio).sort()).toEqual(["forno-aurora.it", null]);
  });

  it("un cliente con pacchetti non si elimina per sbaglio", async () => {
    await db.insert(pacchettiOre).values({ clienteId: forno, minuti: 600, acquistato: "2026-01-10" });
    const { eq } = await import("drizzle-orm");
    await expect(db.delete(clienti).where(eq(clienti.id, forno))).rejects.toThrow();
  });
});

describe("pacchetti proposti dalle fatture", () => {
  it("propone le righe con un pacchetto ore, una volta sola", async () => {
    const [f1, f2] = await db
      .insert(fatture)
      .values([
        { ficId: "f1", numero: "12", data: "2026-11-25", clienteId: forno },
        { ficId: "f2", numero: "3", data: "2026-02-01", clienteId: ottica },
      ])
      .returning({ id: fatture.id });
    const righe = await db
      .insert(righeFattura)
      .values([
        { fatturaId: f1.id, posizione: 0, descrizione: "Pacchetto di 20 ore di assistenza", importoNettoCentesimi: 50000 },
        { fatturaId: f1.id, posizione: 1, descrizione: "Hosting annuale forno-aurora.it", importoNettoCentesimi: 18000 },
        { fatturaId: f2.id, posizione: 0, descrizione: "Canone posta\npacchetto domini", importoNettoCentesimi: 9000 },
        { fatturaId: f2.id, posizione: 1, descrizione: "Monte ore 10 h", importoNettoCentesimi: 30000 },
      ])
      .returning({ id: righeFattura.id });

    let proposte = await propostePacchetti(db);
    expect(proposte.map((p) => [p.rigaId, p.minuti, p.clienteId])).toEqual([
      [righe[0].id, 1200, forno],
      [righe[3].id, 600, ottica],
    ]);

    const id = await confermaProposta(db, righe[0].id, { clienteId: forno, minuti: 1200, scadenza: "2027-11-24" });
    const [creato] = await leggiPacchetti(db, { id });
    expect(creato).toMatchObject({
      clienteId: forno,
      minuti: 1200,
      prezzoCentesimi: 50000,
      acquistato: "2026-11-25",
      scadenza: "2027-11-24",
      fatturaId: f1.id,
      numeroFattura: "12",
    });

    await scartaProposta(db, righe[3].id);
    proposte = await propostePacchetti(db);
    expect(proposte).toEqual([]);
  });
});
