import { dataValida } from "./date";
import { leggiImporto } from "./importi";

/*
 * Lettura dei campi dei moduli, lato server. Ogni funzione restituisce il valore
 * pulito oppure lancia un `ErroreCampo` con un messaggio da mostrare così com'è.
 */

export class ErroreCampo extends Error {}

export interface StatoModulo {
  errore: string | null;
  /** Cambia a ogni salvataggio riuscito che resta sulla pagina. */
  salvato?: number;
}

export const STATO_INIZIALE: StatoModulo = { errore: null };

export function testo(dati: FormData, nome: string, { obbligatorio = false, etichetta = nome } = {}): string | null {
  const valore = String(dati.get(nome) ?? "").trim();
  if (!valore) {
    if (obbligatorio) throw new ErroreCampo(`Manca ${etichetta}.`);
    return null;
  }
  return valore.slice(0, 5000);
}

export function intero(dati: FormData, nome: string, etichetta = nome): number | null {
  const valore = String(dati.get(nome) ?? "").trim().replace(/\./g, "");
  if (!valore) return null;
  if (!/^\d+$/.test(valore)) throw new ErroreCampo(`${etichetta}: scrivi un numero intero.`);
  return Number(valore);
}

export function riferimento(dati: FormData, nome: string): number | null {
  const valore = String(dati.get(nome) ?? "").trim();
  return /^\d+$/.test(valore) ? Number(valore) : null;
}

export function data(dati: FormData, nome: string, etichetta = nome): string | null {
  const valore = String(dati.get(nome) ?? "").trim();
  if (!valore) return null;
  if (!dataValida(valore)) throw new ErroreCampo(`${etichetta}: la data non è valida.`);
  return valore;
}

export function importo(dati: FormData, nome: string, etichetta = nome): number | null {
  const centesimi = leggiImporto(String(dati.get(nome) ?? ""));
  if (centesimi !== null && Number.isNaN(centesimi)) {
    throw new ErroreCampo(`${etichetta}: scrivi un importo come 12,50.`);
  }
  if (centesimi !== null && centesimi < 0) throw new ErroreCampo(`${etichetta}: l'importo non può essere negativo.`);
  return centesimi;
}

export function spunta(dati: FormData, nome: string): boolean {
  return dati.get(nome) === "si";
}

export function scelta<T extends string>(
  dati: FormData,
  nome: string,
  valori: readonly T[],
  { obbligatorio = false, etichetta = nome } = {},
): T | null {
  const valore = String(dati.get(nome) ?? "");
  if (!valore) {
    if (obbligatorio) throw new ErroreCampo(`Scegli ${etichetta}.`);
    return null;
  }
  if (!(valori as readonly string[]).includes(valore)) throw new ErroreCampo(`${etichetta}: scelta non valida.`);
  return valore as T;
}

/** Né password né chiavi: per gli accessi si scrive solo il nome della voce su 1Password. */
export function voce1Password(dati: FormData, nome = "voce1Password"): string | null {
  const valore = testo(dati, nome);
  if (valore && (valore.length > 200 || /-----BEGIN|ssh-(rsa|ed25519)|^[A-Za-z0-9+/=_-]{40,}$/.test(valore))) {
    throw new ErroreCampo("Nel campo 1Password va solo il nome della voce, non la password o la chiave.");
  }
  return valore;
}
