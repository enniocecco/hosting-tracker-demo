/**
 * Senza DATABASE_URL l'app si arrangia: database in memoria, dati inventati, nessun
 * login. È una condizione sola per tutte e tre le cose, così non può esistere un
 * database vero con la porta aperta.
 */
export function modalitaDemo(): boolean {
  return !process.env.DATABASE_URL;
}

/**
 * La demo si può modificare solo in sviluppo, dove chi la usa è da solo. In una build
 * di produzione la vedono tutti: nessuno deve poterla cambiare agli altri.
 */
export function solaLettura(): boolean {
  return modalitaDemo() && process.env.NODE_ENV === "production";
}
