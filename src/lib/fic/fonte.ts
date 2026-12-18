/**
 * Da dove arrivano clienti e fatture. Chi la realizza restituisce le risposte così
 * come sono: le controllano `leggiClienti` e `leggiFatture` (tipi.ts), che non si
 * fidano di nessuna fonte.
 */
export interface FonteFic {
  clienti(): Promise<unknown>;
  fatture(): Promise<unknown>;
}
