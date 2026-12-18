"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { apriSessione, chiudiSessione } from "@/lib/auth";
import { passwordGiusta } from "@/lib/password";
import { modalitaDemo } from "@/lib/modalita";
import { chiBussa, contaTentativo, dimenticaTentativi } from "@/lib/tentativi";

export interface StatoAccesso {
  errore: string | null;
}

/** Solo percorsi interni: `?da=` non deve diventare un rimando verso altri siti. */
function destinazioneSicura(valore: FormDataEntryValue | null): string {
  if (typeof valore !== "string" || !/^\/(?![/\\])/.test(valore)) return "/";
  return valore;
}

export async function accedi(_prima: StatoAccesso, dati: FormData): Promise<StatoAccesso> {
  // Nella demo non c'è niente da proteggere, e calcolare impronte a richiesta costa.
  if (modalitaDemo()) redirect("/");

  const password = String(dati.get("password") ?? "");
  if (!password) return { errore: "Scrivi la password." };

  // Su Vercel questa intestazione la scrive Vercel: chi bussa non può cambiarla.
  const chi = chiBussa((await headers()).get("x-forwarded-for"));
  let attesa: number;
  try {
    attesa = await contaTentativo(db, chi);
  } catch {
    return { errore: "Non riesco a raggiungere il database: riprova fra poco." };
  }
  if (attesa > 0) {
    const minuti = Math.ceil(attesa / 60_000);
    return { errore: `Troppi tentativi. Riprova fra ${minuti === 1 ? "un minuto" : `${minuti} minuti`}.` };
  }

  let giusta = false;
  try {
    giusta = await passwordGiusta(password, process.env.APP_PASSWORD_HASH);
  } catch (errore) {
    return { errore: (errore as Error).message };
  }
  if (!giusta) return { errore: "Password sbagliata." };

  await dimenticaTentativi(db, chi);
  await apriSessione();
  redirect(destinazioneSicura(dati.get("da")));
}

export async function esci(): Promise<void> {
  await chiudiSessione();
  redirect("/login");
}
