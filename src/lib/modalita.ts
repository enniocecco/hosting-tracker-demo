/**
 * La demo: database in memoria, dati inventati, nessun login. C'è solo in sviluppo
 * (`npm run dev`) e solo senza DATABASE_URL, così un database vero non resta mai con la
 * porta aperta. Un server vero a cui manca la variabile non la accende: accetterebbe
 * dati che al primo riavvio sparirebbero.
 */
export function modalitaDemo(): boolean {
  return !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";
}
