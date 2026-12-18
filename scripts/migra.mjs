/**
 * Applica al database le migrazioni di `drizzle/` che mancano.
 *
 *   npm run db:migrate
 *
 * È pensato per girare da solo prima di ogni pubblicazione. Senza DATABASE_URL non fa
 * niente: la demo le applica da sé.
 *
 * Tutte le migrazioni mancanti passano in una sola transazione: se una fallisce,
 * il database resta com'era. Per non perdere dati rifiuta le migrazioni che
 * cancellano tabelle, colonne o tipi, a meno di MIGRAZIONE_DISTRUTTIVA=si.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import env from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

import { cancellaDati } from "./distruttive.mjs";

env.loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("Migrazioni: DATABASE_URL non impostata, salto.");
  process.exit(0);
}

const cartella = join(process.cwd(), "drizzle");

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  // Quali migrazioni ci sono già: drizzle le segna con il momento della creazione.
  const giaFatte = await client
    .query('select max(created_at) as ultima from drizzle."__drizzle_migrations"')
    .then((r) => Number(r.rows[0]?.ultima ?? 0))
    .catch(() => 0);

  const diario = JSON.parse(readFileSync(join(cartella, "meta", "_journal.json"), "utf8"));
  const mancanti = diario.entries.filter((voce) => voce.when > giaFatte);

  for (const voce of mancanti) {
    const testo = readFileSync(join(cartella, `${voce.tag}.sql`), "utf8");
    if (cancellaDati(testo) && process.env.MIGRAZIONE_DISTRUTTIVA !== "si") {
      throw new Error(
        `La migrazione ${voce.tag} cancella dati. Controllala e, se va bene, rilancia con MIGRAZIONE_DISTRUTTIVA=si.`,
      );
    }
  }

  if (mancanti.length === 0) {
    console.log("Migrazioni: il database è già aggiornato.");
  } else {
    await migrate(drizzle(client), { migrationsFolder: cartella });
    console.log(`Migrazioni: applicate ${mancanti.length} (${mancanti.map((v) => v.tag).join(", ")}).`);
  }

  const file = readdirSync(cartella).filter((nome) => nome.endsWith(".sql"));
  if (file.length !== diario.entries.length) {
    console.warn("Attenzione: in drizzle/ ci sono file .sql che il diario non elenca.");
  }
} catch (errore) {
  console.error(`Migrazioni non riuscite: ${errore.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
