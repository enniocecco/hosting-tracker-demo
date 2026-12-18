import "server-only";

import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import type { Db } from "@/db/connessione";
import * as schema from "@/db/schema";
import { oggiIso } from "@/lib/date";
import type { FonteFic } from "@/lib/fic/fonte";
import { solaLettura } from "@/lib/modalita";

import { fonteFinta } from "./fonte";
import { semina } from "./semina";

/*
 * La demo: un Postgres vero (PGlite, compilato in WebAssembly) che vive nella memoria
 * del processo, con le stesse migrazioni della produzione e i dati inventati.
 */

export interface Demo {
  /** Il giorno da cui sono contate tutte le date. */
  giorno: string;
  db: Db;
  fonte: FonteFic;
}

export async function creaDemo(oggi: string, { bloccata }: { bloccata: boolean }): Promise<Demo> {
  const client = new PGlite();
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await semina(db as unknown as Db, fonteFinta(oggi, { conNovita: false }), oggi);
  // Da qui in poi è Postgres a rifiutare le scritture: vale per tutte le azioni, anche
  // per una scritta domani che si dimenticasse di controllare.
  if (bloccata) await client.exec("set default_transaction_read_only = on");
  return { giorno: oggi, db: db as unknown as Db, fonte: fonteFinta(oggi, { conNovita: true }) };
}

// In globalThis perché Next carica questo modulo più volte (pagine, azioni, ricarica in sviluppo).
const globale = globalThis as typeof globalThis & { demo?: Demo; demoInArrivo?: Promise<void> };

/**
 * Crea la demo alla prima richiesta. In sola lettura nessuno ci ha scritto niente:
 * quando cambia il giorno si rifà, così le scadenze restano quelle giuste anche in un
 * processo acceso da settimane.
 */
export async function preparaDemo(): Promise<void> {
  const oggi = oggiIso();
  const bloccata = solaLettura();
  if (globale.demo && (globale.demo.giorno === oggi || !bloccata)) return;
  // Le richieste che arrivano insieme aspettano la stessa.
  globale.demoInArrivo ??= creaDemo(oggi, { bloccata })
    .then((nuova) => void (globale.demo = nuova))
    .finally(() => (globale.demoInArrivo = undefined));
  await globale.demoInArrivo;
}

export function demo(): Demo {
  if (!globale.demo) throw new Error("La demo non è pronta: chiama prima richiediAccesso().");
  return globale.demo;
}
