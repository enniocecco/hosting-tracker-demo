import "server-only";

import { demo } from "@/demo";
import { modalitaDemo } from "@/lib/modalita";

import { crea, type Db } from "./connessione";

let vero: Db | null = null;

/**
 * Il database, scelto al primo utilizzo: quello vero o la demo (vedi `modalitaDemo`).
 *
 * È pigro perché `next build` importa i moduli anche senza variabili d'ambiente:
 * creare il client subito farebbe fallire la build invece della singola query.
 */
export const db: Db = new Proxy({} as Db, {
  get(_bersaglio, proprieta) {
    const istanza = modalitaDemo() ? demo().db : (vero ??= crea(process.env.DATABASE_URL));
    const valore = Reflect.get(istanza, proprieta, istanza);
    return typeof valore === "function" ? valore.bind(istanza) : valore;
  },
});

export type { Db };
