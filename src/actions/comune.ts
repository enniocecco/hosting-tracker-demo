import "server-only";

import { revalidatePath } from "next/cache";

import { messaggioPrevisto } from "@/lib/errori";
import { solaLettura } from "@/lib/modalita";
import { ErroreCampo } from "@/lib/moduli";

/**
 * Dopo ogni modifica: via le pagine già pronte, che mostrerebbero dati vecchi. In sola
 * lettura non cambia niente, e svuotare la cache sarebbe solo lavoro regalato a chiunque.
 */
export function aggiornaPagine(): void {
  if (!solaLettura()) revalidatePath("/", "layout");
}

/** Un errore previsto diventa il suo messaggio; un guasto va nei log e resta generico. */
export function comeStato(errore: unknown): { errore: string } {
  const previsto = messaggioPrevisto(errore);
  if (!previsto) console.error(errore);
  return { errore: previsto ?? "Non sono riuscito a salvare: riprova." };
}

export function idValido(id: unknown): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new ErroreCampo("Voce non trovata.");
  return n;
}
