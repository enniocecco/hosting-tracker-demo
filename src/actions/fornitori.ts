"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { fornitori } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { spunta, testo, voce1Password, type StatoModulo } from "@/lib/moduli";

import { aggiornaPagine, comeStato, idValido } from "./comune";

function indirizzo(valore: string | null): string | null {
  if (!valore) return null;
  return /^https?:\/\//i.test(valore) ? valore : `https://${valore}`;
}

export async function salvaFornitore(id: number | null, _prima: StatoModulo, dati: FormData): Promise<StatoModulo> {
  await richiediAccesso();
  try {
    const valori = {
      nome: testo(dati, "nome", { obbligatorio: true, etichetta: "il nome" })!,
      categoria: testo(dati, "categoria"),
      pannello: indirizzo(testo(dati, "pannello")),
      mioAccount: spunta(dati, "mioAccount"),
      voce1Password: voce1Password(dati),
      note: testo(dati, "note"),
    };
    if (id) await db.update(fornitori).set(valori).where(eq(fornitori.id, idValido(id)));
    else await db.insert(fornitori).values(valori);
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect("/fornitori");
}

export async function eliminaFornitore(id: number): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    await db.delete(fornitori).where(eq(fornitori.id, idValido(id)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect("/fornitori");
}
