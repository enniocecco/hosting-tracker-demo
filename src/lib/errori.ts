import { ErroreCampo } from "./moduli";

/** Il codice SQLSTATE: Drizzle incarta l'errore di Postgres, che resta nella `cause`. */
function codicePostgres(errore: unknown): string | null {
  for (let e = errore; e instanceof Error; e = e.cause) {
    const codice = (e as { code?: unknown }).code;
    if (typeof codice === "string" && /^[0-9A-Z]{5}$/.test(codice)) return codice;
  }
  return null;
}

const PER_CODICE: Record<string, string> = {
  "23505": "Esiste già una voce con questi dati.",
  "25006": "Demo in sola lettura: online puoi guardare tutto, ma non salvare.",
};

/** Il messaggio da mostrare se l'errore è uno di quelli previsti; `null` se è un guasto. */
export function messaggioPrevisto(errore: unknown): string | null {
  if (errore instanceof ErroreCampo) return errore.message;
  return PER_CODICE[codicePostgres(errore) ?? ""] ?? null;
}
