import { neon } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

/** Il tipo comune ai driver: Neon in produzione, un Postgres locale, PGlite nella demo e nelle prove. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Su Neon le query passano via HTTP, che su Vercel non tiene connessioni aperte;
 * un Postgres qualsiasi (quello locale per lo sviluppo) passa da `pg`.
 */
export function crea(url: string | undefined): Db {
  if (!url) throw new Error("DATABASE_URL non è impostata.");
  if (new URL(url).hostname.endsWith(".neon.tech")) {
    return drizzleNeon({ client: neon(url), schema, casing: "snake_case" }) as unknown as Db;
  }
  return drizzlePg({
    client: new Pool({ connectionString: url, max: 5 }),
    schema,
    casing: "snake_case",
  }) as unknown as Db;
}
