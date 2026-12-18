import { ErroreCampo } from "./moduli";

/** Il codice SQLSTATE: Drizzle incarta l'errore di Postgres, che resta nella `cause`. */
function codicePostgres(errore: unknown): string | null {
  for (let e = errore; e instanceof Error; e = e.cause) {
    const codice = (e as { code?: unknown }).code;
    if (typeof codice === "string" && /^[0-9A-Z]{5}$/.test(codice)) return codice;
  }
  return null;
}

const DOPPIONE = "23505";

/** Il messaggio da mostrare se l'errore è uno di quelli previsti; `null` se è un guasto. */
export function messaggioPrevisto(errore: unknown): string | null {
  if (errore instanceof ErroreCampo) return errore.message;
  return codicePostgres(errore) === DOPPIONE ? "Esiste già una voce con questi dati." : null;
}
