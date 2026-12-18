"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { ciclo, fonte, pagatore, server, statoServer, tipoServer } from "@/db/schema";
import { richiediAccesso } from "@/lib/auth";
import {
  data,
  importo,
  intero,
  riferimento,
  scelta,
  spunta,
  testo,
  voce1Password,
  type StatoModulo,
} from "@/lib/moduli";

import { aggiornaPagine, comeStato, idValido } from "./comune";

export async function salvaServer(id: number | null, _prima: StatoModulo, dati: FormData): Promise<StatoModulo> {
  await richiediAccesso();
  let destinazione: number;
  try {
    const valori = {
      nome: testo(dati, "nome", { obbligatorio: true, etichetta: "il nome" })!,
      fornitoreId: riferimento(dati, "fornitoreId"),
      clienteId: riferimento(dati, "clienteId"),
      tipo: scelta(dati, "tipo", tipoServer.enumValues, { obbligatorio: true, etichetta: "il tipo" })!,
      stato: scelta(dati, "stato", statoServer.enumValues) ?? "attivo",
      ip: testo(dati, "ip"),
      hostname: testo(dati, "hostname"),
      datacenter: testo(dati, "datacenter"),
      sistema: testo(dati, "sistema"),
      pannello: testo(dati, "pannello"),
      voce1Password: voce1Password(dati),
      discoGb: intero(dati, "discoGb", "Disco"),
      costoCentesimi: importo(dati, "costoCentesimi", "Costo"),
      costoCiclo: scelta(dati, "costoCiclo", ciclo.enumValues),
      pagaFornitore: scelta(dati, "pagaFornitore", pagatore.enumValues),
      prossimoRinnovo: data(dati, "prossimoRinnovo", "Prossimo rinnovo"),
      rinnovoAutomatico: spunta(dati, "rinnovoAutomatico"),
      dismissione: data(dati, "dismissione", "Dismissione"),
      fonte: scelta(dati, "fonte", fonte.enumValues) ?? "manuale",
      daVerificare: spunta(dati, "daVerificare"),
      note: testo(dati, "note"),
    };
    if (id) {
      await db.update(server).set(valori).where(eq(server.id, idValido(id)));
      destinazione = id;
    } else {
      const [nuovo] = await db.insert(server).values(valori).returning({ id: server.id });
      destinazione = nuovo.id;
    }
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect(`/server/${destinazione}`);
}

export async function eliminaServer(id: number): Promise<{ errore: string } | void> {
  await richiediAccesso();
  try {
    await db.delete(server).where(eq(server.id, idValido(id)));
  } catch (errore) {
    return comeStato(errore);
  }
  aggiornaPagine();
  redirect("/server");
}
