import { demo } from "@/demo";

import { modalitaDemo } from "../modalita";

/**
 * Da dove arrivano clienti e fatture. Chi la realizza restituisce le risposte così
 * come sono: le controllano `leggiClienti` e `leggiFatture` (tipi.ts), che non si
 * fidano di nessuna fonte.
 */
export interface FonteFic {
  clienti(): Promise<unknown>;
  fatture(): Promise<unknown>;
}

/**
 * La fonte da usare. In questo repository c'è solo quella finta della demo: con un
 * database vero va scritta la propria, e finché manca il pulsante resta spento.
 */
export function fonteCollegata(): FonteFic | null {
  return modalitaDemo() ? demo().fonte : null;
}
