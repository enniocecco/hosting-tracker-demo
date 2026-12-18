"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { clienti, pacchettiOre } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import { spunta, testo, type StatoModulo } from "@/lib/moduli";

import { aggiornaPagine, comeStato, idValido } from "./comune";

function leggi(dati: FormData) {
  return {
    nome: testo(dati, "nome", { obbligatorio: true, etichetta: "il nome" })!,
    partitaIva: testo(dati, "partitaIva"),
    codiceFiscale: testo(dati, "codiceFiscale"),
    email: testo(dati, "email"),
    telefono: testo(dati, "telefono"),
    referente: testo(dati, "referente"),
    indirizzo: testo(dati, "indirizzo"),
    ficId: testo(dati, "ficId"),
    note: testo(dati, "note"),
    daVerificare: spunta(dati, "daVerificare"),
  };
}

export async function salvaCliente(id: number | null, _prima: StatoModulo, dati: FormData): Promise<StatoModulo> {
  await richiediAccesso();
  let destinazione: number;
  try {
    const valori = leggi(dati);
    if (id) {
      await db.update(clienti).set(valori).where(eq(clienti.id, idValido(id)));
      destinazione = id;
    } else {
      const [nuovo] = await db.insert(clienti).values(valori).returning({ id: clienti.id });
      destinazione = nuovo.id;
    }
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect(`/clienti/${destinazione}`);
}

export async function eliminaCliente(id: number): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    // Le ore no: senza cliente non avrebbero senso, e sono lavoro da fatturare.
    if (await db.$count(pacchettiOre, eq(pacchettiOre.clienteId, idValido(id)))) {
      return { errore: "Il cliente ha dei pacchetti ore: eliminali prima." };
    }
    // Servizi, server e fatture restano: perdono solo il cliente.
    await db.delete(clienti).where(eq(clienti.id, idValido(id)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect("/clienti");
}
