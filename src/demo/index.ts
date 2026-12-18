import "server-only";

import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import type { Db } from "@/db/connessione";
import * as schema from "@/db/schema";
import { oggiIso } from "@/lib/date";
import type { FonteFic } from "@/lib/fic/fonte";

import { fonteFinta } from "./fonte";
import { semina } from "./semina";

/*
 * La demo: un Postgres vero (PGlite, compilato in WebAssembly) che vive nella memoria
 * del processo, con le stesse migrazioni della produzione e i dati inventati.
 */

export interface Demo {
  db: Db;
  fonte: FonteFic;
}

export async function creaDemo(oggi: string): Promise<Demo> {
  const client = new PGlite();
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await semina(db as unknown as Db, fonteFinta(oggi, { conNovita: false }), oggi);
  return { db: db as unknown as Db, fonte: fonteFinta(oggi, { conNovita: true }) };
}

// In globalThis perché Next carica questo modulo più volte (pagine, azioni, ricarica in sviluppo).
const globale = globalThis as typeof globalThis & { demo?: Demo; demoInArrivo?: Promise<void> };

/** Crea la demo alla prima richiesta, con le date contate da oggi. Si riparte da capo riavviando. */
export async function preparaDemo(): Promise<void> {
  if (globale.demo) return;
  // Le richieste che arrivano insieme aspettano la stessa.
  globale.demoInArrivo ??= creaDemo(oggiIso())
    .then((nuova) => void (globale.demo = nuova))
    .finally(() => (globale.demoInArrivo = undefined));
  await globale.demoInArrivo;
}

export function demo(): Demo {
  if (!globale.demo) throw new Error("La demo non è pronta: chiama prima richiediAccesso().");
  return globale.demo;
}
