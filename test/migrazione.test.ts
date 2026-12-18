import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

import { cancellaDati } from "../scripts/distruttive.mjs";

/*
 * Il riempimento della migrazione 0001 sui dati com'erano prima: si applica la 0000,
 * si mettono dati inventati con la struttura vecchia, poi si applica la 0001.
 */

function istruzioni(file: string): string[] {
  const testo = readFileSync(fileURLToPath(new URL(`../drizzle/${file}`, import.meta.url)), "utf8");
  return testo.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
}

async function esegui(db: PGlite, file: string) {
  for (const sql of istruzioni(file)) await db.exec(sql);
}

describe("migrazioni che cancellano dati", () => {
  it("si riconoscono", () => {
    expect(cancellaDati('ALTER TABLE "clienti" DROP COLUMN "note";')).toBe(true);
    expect(cancellaDati('drop table "fatture" cascade;')).toBe(true);
    expect(cancellaDati('DELETE FROM "servizi" WHERE "stato" = \'disdetto\';')).toBe(true);
    // Le regole sulle chiavi esterne e i vincoli non cancellano righe.
    expect(cancellaDati('ALTER TABLE "a" ADD FOREIGN KEY ("b") REFERENCES "c"("id") ON DELETE cascade;')).toBe(false);
    expect(cancellaDati('ALTER TABLE "a" ALTER COLUMN "b" DROP NOT NULL;')).toBe(false);
  });

  it("nel progetto non ce ne sono", () => {
    const file = readdirSync(fileURLToPath(new URL("../drizzle", import.meta.url))).filter((f) => f.endsWith(".sql"));
    expect(file.length).toBeGreaterThan(0);
    for (const f of file) expect(cancellaDati(istruzioni(f).join("\n")), f).toBe(false);
  });
});

describe("migrazione 0001: campi di gestione", () => {
  it("riempie solo i casi sicuri", async () => {
    const db = new PGlite();
    await esegui(db, "0000_iniziale.sql");
    await db.exec(`
      insert into clienti (id, nome) values (1, 'Forno Aurora'), (2, 'Ottica Sole');
      insert into fornitori (id, nome) values (1, 'Provider Esempio'), (2, 'Registrar Esempio');
      insert into server (id, nome, fornitore_id, cliente_id) values (1, 'Server mio', 1, null), (2, 'Server del cliente', 1, 2);
      insert into servizi (id, cliente_id, tipo, nome, server_id, fonte, da_verificare, stato, prossimo_rinnovo, note) values
        (1, 1, 'hosting', 'forno-aurora.it', 1, 'fattura', true, 'attivo', '2025-05-10', 'Ricavato dalle fatture. La riga comprende anche: email, dominio.'),
        (2, 1, 'dominio', 'forno-aurora.it', null, 'pubblica', true, 'attivo', '2027-01-10', null),
        (3, 2, 'hosting', 'ottica-sole.it', 2, 'manuale', false, 'attivo', null, null),
        (4, 2, 'manutenzione', 'Manutenzione', null, 'fattura', false, 'attivo', '2026-01-01', null),
        (5, 2, 'email', 'Caselle', null, 'fattura', true, 'disdetto', '2023-02-01', null);
      insert into fatture (id, fic_id, data, cliente_id) values (1, 'f1', '2024-05-10', 1), (2, 'f2', '2023-02-01', 2);
      insert into righe_fattura (fattura_id, posizione, servizio_id) values (1, 1, 1), (2, 1, 5);
    `);
    await esegui(db, "0001_campi_gestione.sql");

    const { rows } = await db.query<Record<string, unknown>>(`
      select id, prossima_fattura::text, prossimo_rinnovo::text, gestione, account, paga_fornitore,
        fatturazione, compreso_in_id
      from servizi order by id`);
    const per = Object.fromEntries(rows.map((r) => [r.id, r]));

    // Hosting ricavato dalle fatture: la data è la prossima fattura, non una scadenza.
    expect(per[1]).toMatchObject({
      prossima_fattura: "2025-05-10",
      prossimo_rinnovo: null,
      fatturazione: "si",
      gestione: "io",
      account: "io",
      paga_fornitore: "io",
    });
    // Il dominio scritto nella riga dell'hosting: compreso nell'hosting.
    expect(per[2]).toMatchObject({
      prossimo_rinnovo: "2027-01-10",
      prossima_fattura: null,
      fatturazione: "compreso",
      compreso_in_id: 1,
      gestione: "io",
      account: null,
      paga_fornitore: null,
    });
    // Sul server del cliente, senza fatture: niente di sicuro, resta da scegliere.
    expect(per[3]).toMatchObject({ gestione: null, account: null, paga_fornitore: null, fatturazione: null });
    // Già controllato dall'utente: la data resta dov'è.
    expect(per[4]).toMatchObject({ prossimo_rinnovo: "2026-01-01", prossima_fattura: null });
    // Disdetto: non si dice che lo fatturo.
    expect(per[5]).toMatchObject({ fatturazione: null });

    const { rows: srv } = await db.query<{ id: number; paga_fornitore: string | null }>(
      "select id, paga_fornitore from server order by id",
    );
    expect(srv).toEqual([
      { id: 1, paga_fornitore: "io" },
      { id: 2, paga_fornitore: null },
    ]);
    const { rows: forn } = await db.query<{ nome: string }>("select nome from fornitori where mio_account");
    expect(forn).toEqual([{ nome: "Provider Esempio" }]);
    const { rows: interni } = await db.query("select * from clienti where interno");
    expect(interni).toEqual([]);
    await db.close();
  });
});
